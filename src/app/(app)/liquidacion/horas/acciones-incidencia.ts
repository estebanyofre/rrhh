"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";
import type { EstadoIncidenciaPresentismo } from "@/components/liquidacion/FormularioIncidenciaPresentismo";

/**
 * TK-67: registra una tardanza o salida anticipada desde Horas trabajadas.
 * Permiso antes que datos: exige `faltas:registrar` (el caso de uso vuelve a
 * exigirlo y la base controla el alcance). Solo la CONFIRMADA prorratea por
 * horas en el presentismo.
 */
export async function registrarIncidencia(
  _: EstadoIncidenciaPresentismo, form: FormData,
): Promise<EstadoIncidenciaPresentismo> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("faltas:registrar")) {
    return { error: "No tenés permiso para registrar incidencias de presentismo." };
  }

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const empleadoId = Number(texto("empleadoId"));
  const fechaTexto = texto("fecha");
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaTexto) ? fechaTexto
    : /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fechaTexto)
      ? `${fechaTexto.slice(6)}-${fechaTexto.slice(3, 5)}-${fechaTexto.slice(0, 2)}`
      : fechaTexto;
  const tipoTexto = texto("tipo");
  const tipo = tipoTexto === "TARDANZA" || tipoTexto === "SALIDA_ANTICIPADA" ? tipoTexto : null;
  const minutos = Number(texto("minutos"));
  const estadoTexto = texto("estado") || "CONFIRMADA";
  const estado = estadoTexto === "CONFIRMADA" || estadoTexto === "PENDIENTE" ? estadoTexto : null;
  const motivo = texto("motivo") || null;

  const errores: { [campo: string]: string } = {};
  if (!Number.isSafeInteger(empleadoId) || empleadoId < 1) errores.empleado = "Elegí el empleado.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) errores.fecha = "Elegí la fecha de la incidencia.";
  if (!tipo) errores.tipo = "Elegí tardanza o salida anticipada.";
  if (!Number.isSafeInteger(minutos) || minutos < 1 || minutos > 1440) {
    errores.minutos = "Ingresá minutos entre 1 y 1440.";
  }
  if (!estado) errores.estado = "Elegí confirmada o pendiente de revisión.";
  if (Object.keys(errores).length > 0) return { errores };

  try {
    await liquidacion.registrarIncidenciaPresentismo(actor, {
      empleadoId, fecha, tipo: tipo!, minutos, estado: estado!, motivo,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") {
      return { error: "No tenés permiso para registrar incidencias de presentismo." };
    }
    if (error.codigo === "AUT-FUERA-DE-ALCANCE") {
      return { error: "El legajo está fuera de tu alcance." };
    }
    if (error.codigo === "LIQ-PRESENTISMO-NO-ENCONTRADO") {
      return { errores: { empleado: "No se encontró el empleado." } };
    }
    if (error.codigo === "LIQ-PRESENTISMO-VALOR-INVALIDO") {
      return { errores: { minutos: "Revisá la fecha, el tipo y los minutos cargados." } };
    }
    throw error;
  }
  revalidatePath("/liquidacion/horas");
  return { guardada: true };
}
