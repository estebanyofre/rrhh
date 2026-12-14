"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

function volver(periodoId: number, error?: string): never {
  const destino = `/liquidacion/planillas/${periodoId}`;
  redirect(error ? `${destino}?errorConciliacion=${encodeURIComponent(error)}` : destino);
}

function mensajeError(codigo: string): string {
  switch (codigo) {
    case "AUT-SIN-PERMISO": return "No tenés permiso para conciliar con el estudio.";
    case "CON-ENCABEZADO-INVALIDO": return "El archivo no tiene el encabezado v1 esperado. Descargá una exportación del sistema para ver el formato.";
    case "CON-SIN-RESULTADOS": return "El archivo no trae filas de resultados.";
    case "CON-FILA-INVALIDA": return "Una fila del archivo tiene importes o estados inválidos. Revisá el archivo completo e intentá de nuevo.";
    case "CON-EMPRESA-INCORRECTA": return "El archivo es de otra empresa: no se importó nada.";
    case "CON-PERIODO-INCORRECTO": return "El archivo es de otro período: no se importó nada.";
    case "CON-LEGAJO-DESCONOCIDO": return "El archivo trae un legajo que no está en esta planilla: no se importó nada.";
    case "CON-PERIODO-NO-ENCONTRADO": return "No se encontró ese período.";
    case "CON-MOTIVO-REQUERIDO": return "Ingresá el motivo de la rectificativa.";
    case "CON-IMPORTE-INVALIDO": return "El importe de la rectificativa tiene que ser distinto de cero.";
    case "CON-RECTIFICATIVA-NO-PAGADA": return "La rectificativa solo se registra sobre una planilla pagada; la diferencia queda visible para corregirla antes del pago.";
    case "CON-RESULTADO-NO-ENCONTRADO": return "No se encontró ese resultado importado.";
    default: return "No se pudo completar la operación.";
  }
}

/** UC-95: importa el archivo de resultados del estudio (idempotente por huella). */
export async function importarResultados(periodoId: number, form: FormData): Promise<void> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conciliacion:importar")) volver(periodoId, "No tenés permiso para importar resultados.");
  const archivo = form.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) volver(periodoId, "Elegí el archivo de resultados del estudio.");
  const texto = await archivo.text();
  try {
    await liquidacion.importarResultadosEstudio(actor, idDe<"PeriodoLiquidacion">(periodoId), texto);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    volver(periodoId, mensajeError(error.codigo));
  }
  revalidatePath(`/liquidacion/planillas/${periodoId}`);
  volver(periodoId);
}

/** UC-96: registra una rectificativa sobre un resultado importado (planilla pagada). */
export async function registrarRectificativa(periodoId: number, form: FormData): Promise<void> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conciliacion:importar")) volver(periodoId, "No tenés permiso para registrar rectificativas.");
  const resultadoId = Number(form.get("resultadoId"));
  const importePesos = Number(form.get("importe"));
  const motivoTexto = form.get("motivo");
  const motivo = typeof motivoTexto === "string" ? motivoTexto : "";
  if (!Number.isSafeInteger(resultadoId) || resultadoId < 1 || !Number.isFinite(importePesos)) {
    volver(periodoId, "Revisá el resultado y el importe de la rectificativa.");
  }
  try {
    await liquidacion.registrarRectificativa(actor, resultadoId, Math.round(importePesos * 100), motivo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    volver(periodoId, mensajeError(error.codigo));
  }
  revalidatePath(`/liquidacion/planillas/${periodoId}`);
  volver(periodoId);
}
