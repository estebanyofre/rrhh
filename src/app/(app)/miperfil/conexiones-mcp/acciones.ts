"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { DomainError } from "@/domain/shared/DomainError";
import { esUuid } from "@/domain/shared/Ids";
import { PERMISOS_OPERATIVOS_MCP, type PermisoOperativoMcp } from "@/components/seguridad/permisosOperativosMcp";
import { crearContenedor } from "@/lib/container";

const RUTA = "/miperfil/conexiones-mcp";

/**
 * TK-85/TK-89 · conexiones MCP propias: el formulario solo puede elegir
 * permisos operativos que el actor tenga hoy; el dueño de todo —actor,
 * empresa y sesión web— sale de la sesión verificada por el servidor.
 */

export interface EstadoCrearConexion {
  readonly error?: string;
  readonly secreto?: string;
}

export interface EstadoRotarConexion {
  readonly error?: string;
  readonly secreto?: string;
}

export interface EstadoRevocarConexion extends EstadoConfirmacion {
  readonly error?: string;
  readonly revocada?: boolean;
}

const MENSAJES: Record<string, string> = {
  "AUT-SIN-PERMISO": "No tenés permiso para gestionar conexiones MCP.",
  "AUT-FUERA-DE-ALCANCE": "Tu sesión no tiene una empresa activa para gestionar conexiones.",
  "AUT-SIN-EMPRESA": "Tu sesión no tiene una empresa activa para gestionar conexiones.",
  "AUT-SESION-PENDIENTE": "Tu sesión todavía no está verificada. Completá el código de la app para seguir.",
  "MCP-SESION-NO-VERIFICADA":
    "Tu sesión web no está verificada para esta operación. Volvé a ingresar y verificá el doble factor si lo tenés activo.",
  "MCP-PERMISOS-INVALIDOS": "Elegí al menos un permiso que hoy tengas en esta empresa.",
  "MCP-EXPIRACION-INVALIDA": "Revisá la fecha de vencimiento: tiene que ser una fecha futura y es obligatoria para escritura.",
  "MCP-CONEXION-INVALIDA": "Completá el nombre de la conexión y la integración.",
  "MCP-CONEXION-NO-AUTORIZADA": "Esa conexión no es tuya o ya no está activa.",
  "MCP-CONEXION-YA-REVOCADA": "Esa conexión ya estaba revocada.",
};

async function actorActual(): Promise<ContextoUsuario> {
  const actor = await crearContenedor().sesion.actual();
  if (!actor) redirect("/login");
  return actor;
}

/**
 * Puerta única de la pantalla (página y acciones): primero el permiso del
 * actor y después la misma configuración explícita del transporte MCP,
 * publicada por el contenedor. Sin configuración no hay endpoint ni
 * gestión: la validación de la URL vive solo en el transporte y no se
 * duplica acá.
 */
function verificarPuerta(actor: ContextoUsuario): string | null {
  if (!actor.sesionVerificada) return MENSAJES["AUT-SESION-PENDIENTE"]!;
  if (actor.esSuperAdmin || actor.empresaId === null || actor.perfil === null) {
    return MENSAJES["AUT-SIN-EMPRESA"]!;
  }
  if (!crearContenedor().conexionesMcp.configuracion()) {
    return "Las conexiones MCP no están habilitadas en este servidor.";
  }
  return null;
}

function gestor() {
  return crearContenedor().conexionesMcp;
}

function mensajeDe(error: unknown): string {
  if (error instanceof DomainError) {
    return MENSAJES[error.codigo] ?? "No se pudo completar la operación. Revisá los datos e intentalo de nuevo.";
  }
  throw error;
}

function texto(form: FormData, campo: string): string {
  const valor = form.get(campo);
  return typeof valor === "string" ? valor.trim() : "";
}

/**
 * `session_id` de los claims firmados de la sesión web, con `sub === actor`.
 * Jamás del formulario: un `session_id` ajeno o inventado no emite evidencia.
 * Lanza el error estable que la pantalla traduce.
 */
async function sesionWebVerificada(actor: ContextoUsuario): Promise<string> {
  let detalle: Awaited<ReturnType<ReturnType<typeof crearContenedor>["sesion"]["detalle"]>>;
  try {
    detalle = await crearContenedor().sesion.detalle();
  } catch {
    throw new DomainError("MCP-SESION-NO-VERIFICADA", { usuarioId: actor.id });
  }
  if (
    !detalle || detalle.usuarioId !== actor.id ||
    typeof detalle.sessionId !== "string" || !esUuid(detalle.sessionId)
  ) {
    throw new DomainError("MCP-SESION-NO-VERIFICADA", { usuarioId: actor.id });
  }
  return detalle.sessionId;
}

/** ISO `YYYY-MM-DD` de DD/MM/AAAA o del selector nativo; vacío si no es fecha real. */
function fechaISOdeTexto(valor: string): string {
  const isoDirecto = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor.trim())?.[0];
  const coincidencia = isoDirecto ? null : /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim());
  const iso = isoDirecto ?? (coincidencia ? `${coincidencia[3]}-${coincidencia[2]}-${coincidencia[1]}` : "");
  if (!iso) return "";
  const fecha = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== iso ? "" : iso;
}

/** La fecha calendario ingresada vence al finalizar ese día; vacía = sin vencimiento. */
function vencimientoDe(valor: string, ahora: Date): Date | null | "invalido" {
  const textoVencimiento = valor.trim();
  if (!textoVencimiento) return null;
  const iso = fechaISOdeTexto(textoVencimiento);
  if (!iso) return "invalido";
  const expiraEn = new Date(`${iso}T23:59:59.999Z`);
  return expiraEn.getTime() > ahora.getTime() ? expiraEn : "invalido";
}

function idConexionDe(form: FormData): string | null {
  const valor = texto(form, "conexionId");
  return /^[1-9]\d{0,18}$/.test(valor) && BigInt(valor) <= 9223372036854775807n ? valor : null;
}

export async function crearConexion(
  _estado: EstadoCrearConexion,
  form: FormData,
): Promise<EstadoCrearConexion> {
  const actor = await actorActual();
  const puertaError = verificarPuerta(actor);
  if (puertaError) return { error: puertaError };

  const nombre = texto(form, "nombre");
  const integracion = texto(form, "integracion");
  if (!nombre || !integracion) return { error: MENSAJES["MCP-CONEXION-INVALIDA"]! };

  const expiraEn = vencimientoDe(texto(form, "expiraEn"), new Date());
  if (expiraEn === "invalido") return { error: MENSAJES["MCP-EXPIRACION-INVALIDA"]! };
  const permisos = [...new Set(form.getAll("permisos").map(String))];
  const permisosValidos = permisos.length > 0 && permisos.every((permiso) =>
    (PERMISOS_OPERATIVOS_MCP as readonly string[]).includes(permiso) &&
    actor.permisos.has(permiso as PermisoOperativoMcp));
  if (!permisosValidos) return { error: MENSAJES["MCP-PERMISOS-INVALIDOS"]! };
  const escritura = form.get("escritura") === "si";
  if (escritura && expiraEn === null) return { error: MENSAJES["MCP-EXPIRACION-INVALIDA"]! };

  try {
    const sesionWeb = await sesionWebVerificada(actor);
    const { secreto } = await gestor().crearClave(actor, sesionWeb, {
      nombre,
      integracion,
      permisos: permisos as PermisoOperativoMcp[],
      escritura,
      expiraEn,
    });
    return { secreto };
  } catch (error) {
    return { error: mensajeDe(error) };
  }
}

export async function rotarConexion(
  _estado: EstadoRotarConexion,
  form: FormData,
): Promise<EstadoRotarConexion> {
  const actor = await actorActual();
  const puertaError = verificarPuerta(actor);
  if (puertaError) return { error: puertaError };

  const conexionId = idConexionDe(form);
  if (!conexionId) return { error: "La conexión elegida no es válida." };

  try {
    const sesionWeb = await sesionWebVerificada(actor);
    const { secreto } = await gestor().rotarClave(actor, sesionWeb, conexionId);
    return { secreto };
  } catch (error) {
    return { error: mensajeDe(error) };
  }
}

export async function revocarConexion(
  _estado: EstadoRevocarConexion,
  form: FormData,
): Promise<EstadoRevocarConexion> {
  const actor = await actorActual();
  const puertaError = verificarPuerta(actor);
  if (puertaError) return { error: puertaError };

  const conexionId = idConexionDe(form);
  if (!conexionId) return { error: "La conexión elegida no es válida." };

  try {
    await gestor().revocar(actor, conexionId);
  } catch (error) {
    return { error: mensajeDe(error) };
  }
  revalidatePath(RUTA);
  return { revocada: true };
}
