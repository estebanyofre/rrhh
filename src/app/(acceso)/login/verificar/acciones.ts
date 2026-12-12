"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { EstadoVerificacionDobleFactor } from "@/components/acceso/FormularioVerificarDobleFactor";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";
import { NOMBRE_COOKIE_DISPOSITIVO } from "@/application/shared/DobleFactor";
import { destinoSeguro } from "../destino";

type Actor = NonNullable<Awaited<ReturnType<ReturnType<typeof crearContenedor>["sesion"]["actual"]>>>;

/** Nombre legible del dispositivo para la lista de Seguridad (UC-69). */
async function nombreDelDispositivo(): Promise<string> {
  const agente = (await headers()).get("user-agent") ?? "";
  const navegador = /Edg\//.test(agente)
    ? "Edge"
    : /Firefox\//.test(agente)
      ? "Firefox"
      : /Chrome\//.test(agente)
        ? "Chrome"
        : /Safari\//.test(agente)
          ? "Safari"
          : "Navegador";
  const sistema = /Windows/.test(agente)
    ? "Windows"
    : /Android/.test(agente)
      ? "Android"
      : /iPhone|iPad/.test(agente)
        ? "iPhone"
        : /Mac OS X/.test(agente)
          ? "macOS"
          : /Linux/.test(agente)
            ? "Linux"
            : "este equipo";
  return `${navegador} · ${sistema}`;
}

/** TK-56: la cookie del dispositivo recordado vive 30 días y nunca se lee desde el navegador. */
async function guardarDispositivo(token: string) {
  const almacen = await cookies();
  almacen.set(NOMBRE_COOKIE_DISPOSITIVO, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
}

function destinoTrasVerificar(actor: Actor, next: string): string {
  if (actor.esSuperAdmin) return "/plataforma";
  if (actor.empresaId === null) return "/empresas";
  return next;
}

async function actorPendiente() {
  const actor = await crearContenedor().sesion.actual();
  if (!actor) redirect("/login?next=%2Flogin%2Fverificar");
  return actor;
}

function errorDeVerificacion(error: unknown): EstadoVerificacionDobleFactor | never {
  if (error instanceof DomainError) {
    if (error.codigo === "DFA-CODIGO-INVALIDO") {
      return { error: "El código no es correcto o ya fue usado. Revisá el código e intentalo de nuevo." };
    }
    if (error.codigo === "AUT-SIN-PERMISO") {
      return { error: "La sesión no coincide con el código. Cerrá sesión e ingresá de nuevo." };
    }
  }
  throw error;
}

/** UC-66: verifica el código de la app y entra a su destino. */
export async function verificarCodigoDobleFactor(
  _estado: EstadoVerificacionDobleFactor,
  formData: FormData,
): Promise<EstadoVerificacionDobleFactor> {
  const actor = await actorPendiente();
  const next = destinoSeguro(formData.get("next"));
  try {
    const resultado = await crearContenedor().dobleFactor.verificarCodigo(actor, String(formData.get("codigo") ?? ""), {
      recordar: formData.get("recordar") === "on",
      nombreDispositivo: await nombreDelDispositivo(),
    });
    if (resultado.tokenDispositivo) await guardarDispositivo(resultado.tokenDispositivo);
  } catch (error) {
    return errorDeVerificacion(error);
  }
  redirect(destinoTrasVerificar(actor, next));
}

/**
 * UC-67: un código de respaldo verifica la sesión una sola vez. Al entrar se
 * sugiere volver a Seguridad para configurar de nuevo la app, porque el
 * teléfono con la app puede haberse perdido.
 */
export async function usarCodigoRespaldoDobleFactor(
  _estado: EstadoVerificacionDobleFactor,
  formData: FormData,
): Promise<EstadoVerificacionDobleFactor> {
  const actor = await actorPendiente();
  try {
    const resultado = await crearContenedor().dobleFactor.usarCodigoRespaldo(actor, String(formData.get("codigoRespaldo") ?? ""), {
      recordar: formData.get("recordar") === "on",
      nombreDispositivo: await nombreDelDispositivo(),
    });
    if (resultado.tokenDispositivo) await guardarDispositivo(resultado.tokenDispositivo);
  } catch (error) {
    return errorDeVerificacion(error);
  }
  redirect(actor.esSuperAdmin ? "/plataforma/seguridad?codigo-respaldo=usado" : "/miperfil/seguridad?codigo-respaldo=usado");
}
