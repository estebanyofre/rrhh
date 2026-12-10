"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoTasa } from "@/components/liquidacion/FormularioTasa";

export async function cargarTasa(_: EstadoTasa, form: FormData): Promise<EstadoTasa> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) return { error: "No tenés permiso para cargar tasas." };

  const conceptoId = Number(form.get("conceptoId"));
  const tasaTexto = typeof form.get("tasa") === "string" ? (form.get("tasa") as string).replace(",", ".").trim() : "";
  const vigencia = typeof form.get("vigencia") === "string" ? (form.get("vigencia") as string) : "";
  const partes = /^(\d{1,3})(?:\.(\d{1,3}))?$/.exec(tasaTexto);
  const tasa = partes ? Number(partes[1]) * 1000 + Number((partes[2] ?? "").padEnd(3, "0")) : NaN;
  const desde = /^\d{4}-\d{2}$/.test(vigencia) ? `${vigencia}-01` : vigencia;

  if (!Number.isSafeInteger(conceptoId) || conceptoId < 1) return { error: "El concepto no es válido." };
  if (!Number.isSafeInteger(tasa) || tasa < 0 || tasa > 100000) {
    return { error: "La tasa tiene que estar entre 0 y 100, con hasta tres decimales." };
  }
  let retroactiva;
  try {
    retroactiva = await liquidacion.cargarTasaConcepto(actor, idDe<"Concepto">(conceptoId), tasa, desde);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para cargar tasas." };
    if (error.codigo === "LIQ-TASA-VALOR-INVALIDO") return { error: "La tasa tiene que estar entre 0 y 100, con hasta tres decimales." };
    if (error.codigo === "LIQ-TASA-VIGENCIA-INVALIDA") return { error: "Elegí el mes desde el que rige la tasa." };
    if (error.codigo === "TASA-VIGENCIA-SOLAPADA") return { error: "Esa vigencia se solapa con una tasa ya cargada para este concepto." };
    if (error.codigo === "LIQ-CONCEPTO-NO-ENCONTRADO") return { error: "No se encontró ese concepto." };
    throw error;
  }
  revalidatePath("/liquidacion/conceptos");
  return retroactiva ? { guardada: true, retroactiva } : { guardada: true };
}
