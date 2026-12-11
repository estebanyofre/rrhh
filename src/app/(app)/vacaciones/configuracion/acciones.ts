"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoEscala } from "@/components/vacaciones/FormularioEscala";
import type { EstadoSaldos } from "@/components/vacaciones/FormularioSaldos";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import type { EstadoGrupo } from "@/components/vacaciones/FormularioGrupoCobertura";

const hoyIso = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

function isoEnUnAnio(): string {
  const fecha = new Date();
  fecha.setFullYear(fecha.getFullYear() + 1);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(fecha);
}

/** RN-VAC-16: texto del conflicto preexistente con vacaciones ya aprobadas. */
function textoConflicto(c: { grupo: string; minimo: number; disponiblesMinimos: number; fechasBajoMinimo: readonly string[] }): string {
  const fechas = c.fechasBajoMinimo.map((f) => f.split("-").reverse().join("/")).join(", ");
  return `Cobertura del grupo ${c.grupo}: con las vacaciones ya aprobadas, los días ${fechas} quedarían ` +
    `${c.disponiblesMinimos} de ${c.minimo} disponibles (mínimo ${c.minimo}).`;
}

export async function guardarEscala(_: EstadoEscala, form: FormData): Promise<EstadoEscala> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:administrar")) return { error: "No tenés permiso para editar la escala." };
  const entrada = form.get("escala");
  const texto = typeof entrada === "string" ? entrada.trim() : "";
  const escala = [];
  for (const linea of texto.split(/\r?\n/)) {
    const tramo = /^(\d+)\s*,\s*(\d*)\s*,\s*(\d+)$/.exec(linea.trim());
    if (!tramo) return { texto, error: "Escribí cada tramo como desde, hasta, días. Dejá vacío el tope del último tramo." };
    escala.push({ aniosDesde: Number(tramo[1]), aniosHasta: tramo[2] ? Number(tramo[2]) : null, dias: Number(tramo[3]) });
  }
  const configuracion = await vacaciones.consultarEscala(actor);
  if (!configuracion) return { texto, error: "No hay una empresa única configurada." };
  try {
    await vacaciones.guardarEscalaAntiguedad(actor, configuracion.empresa, escala);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "VAC-ESCALA-SOLAPADA") return { texto, error: "Los tramos no pueden solaparse." };
    if (error.codigo === "VAC-ESCALA-INVALIDA") return { texto, error: "La escala debe empezar en cero, continuar sin huecos y terminar con un tramo sin tope. Los días deben ser positivos." };
    if (error.codigo === "AUT-SIN-PERMISO") return { texto, error: "No tenés permiso para editar la escala." };
    throw error;
  }
  revalidatePath("/vacaciones/configuracion");
  return { guardada: true };
}

export async function calcularSaldos(_: EstadoSaldos, form: FormData): Promise<EstadoSaldos> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:administrar")) return { error: "No tenés permiso para calcular saldos." };
  const periodo = Number(form.get("periodo"));
  if (!Number.isInteger(periodo) || periodo < 1900 || periodo > 32767) {
    return { error: "Elegí un período válido." };
  }
  try {
    await vacaciones.calcularSaldos(actor, periodo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para calcular saldos." };
    if (error.codigo === "VAC-ESCALA-INCOMPLETA") {
      return { error: "La escala de antigüedad no cubre a todos los empleados. Revisá los tramos." };
    }
    if (error.codigo === "VAC-EMPRESA-INVALIDA") return { error: "No hay una empresa única configurada." };
    if (error.codigo === "VAC-PERIODO-INVALIDO") return { error: "Elegí un período válido." };
    throw error;
  }
  revalidatePath("/vacaciones/configuracion");
  return { calculado: true };
}

/**
 * UC-44 (M3.1 · RN-VAC-13/16): guarda un grupo de cobertura (alta o edición)
 * y, con vacaciones ya aprobadas, informa los conflictos preexistentes del
 * año siguiente sin modificar ninguna solicitud.
 */
export async function guardarGrupoCobertura(_: EstadoGrupo, form: FormData): Promise<EstadoGrupo> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:administrar")) return { error: "No tenés permiso para configurar la cobertura." };

  const nombre = typeof form.get("nombre") === "string" ? (form.get("nombre") as string).trim() : "";
  const minimo = Number(form.get("minimo"));
  const grupoId = Number(form.get("grupoId"));
  const integrantes = [...new Set(form.getAll("integrantes").map(Number))]
    .filter((id) => Number.isSafeInteger(id) && id >= 1);

  if (!nombre) return { error: "Poné el nombre del grupo." };
  if (!Number.isInteger(minimo) || minimo < 1 || minimo > 99) {
    return { error: "La cobertura mínima tiene que estar entre 1 y 99." };
  }
  if (integrantes.length === 0) return { error: "Elegí al menos un integrante del grupo." };

  const configuracion = await vacaciones.consultarEscala(actor);
  if (!configuracion) return { error: "No hay una empresa única configurada." };

  try {
    await vacaciones.guardarGrupoCobertura(actor, {
      empresaId: configuracion.empresa,
      grupoId: Number.isInteger(grupoId) && grupoId >= 1 ? grupoId : null,
      nombre, minimo, activo: true,
      integrantes: integrantes.map((id) => idDe<"Empleado">(id)),
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para configurar la cobertura." };
    if (error.codigo === "VAC-GRUPO-NOMBRE-REQUERIDO") return { error: "Poné el nombre del grupo." };
    if (error.codigo === "VAC-GRUPO-NOMBRE-DUPLICADO") return { error: "Ya existe un grupo con ese nombre." };
    if (error.codigo === "VAC-GRUPO-MINIMO-INVALIDO") return { error: "La cobertura mínima tiene que estar entre 1 y 99." };
    if (error.codigo === "VAC-GRUPO-INTEGRANTES-DUPLICADOS") return { error: "Hay integrantes repetidos en la selección." };
    if (error.codigo === "VAC-GRUPO-INTEGRANTES-VACIOS") return { error: "Elegí al menos un integrante del grupo." };
    if (error.codigo === "AUT-FUERA-DE-ALCANCE") return { error: "No hay una empresa única configurada." };
    throw error;
  }

  // RN-VAC-16: conflictos preexistentes con vacaciones ya aprobadas, para el
  // año siguiente. Solo informa; no modifica solicitudes aprobadas.
  let conflictos: readonly string[] = [];
  try {
    const evaluados = await vacaciones.consultarConflictosCobertura(
      actor, configuracion.empresa, hoyIso(), isoEnUnAnio());
    conflictos = evaluados.map(textoConflicto);
  } catch {
    conflictos = []; // el conflicto es informativo: no interrumpe el guardado
  }
  revalidatePath("/vacaciones/configuracion");
  return { guardado: true, conflictos };
}

/** UC-44 · RN-VAC-13: desactiva un grupo conservando sus datos y auditoría. */
export async function desactivarGrupoCobertura(objetivo: string, _: EstadoConfirmacion, form: FormData): Promise<EstadoConfirmacion> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:administrar")) return { error: "No tenés permiso para configurar la cobertura." };
  const grupoId = Number(/^[1-9]\d*$/.test(objetivo) ? objetivo : String(form.get("grupo") ?? ""));
  if (!Number.isSafeInteger(grupoId) || grupoId < 1) return { error: "El grupo no es válido." };
  try {
    await vacaciones.desactivarGrupoCobertura(actor, grupoId);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para configurar la cobertura." };
    throw error;
  }
  revalidatePath("/vacaciones/configuracion");
  return {};
}
