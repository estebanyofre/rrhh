"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";

const RUTA = "/liquidacion/recibos";

function volver(error?: string): never {
  redirect(error ? `${RUTA}?error=${encodeURIComponent(error)}` : RUTA);
}

function mensajeError(codigo: string): string {
  switch (codigo) {
    case "AUT-SIN-PERMISO": return "No tenés permiso para emitir recibos.";
    case "REC-NO-ENCONTRADO": return "No se encontró esa línea pagada.";
    case "REC-LINEA-NO-PAGADA": return "Solo se emiten recibos de planillas pagadas.";
    case "REC-CONTENIDO-INCOMPLETO": return "Falta el contenido obligatorio del recibo (art. 138: empleador, CUITs, categoría o neto). Completá los datos del legajo y de la empresa e intentá de nuevo.";
    case "REC-MEDIO-INVALIDO": return "El medio de entrega no es válido.";
    case "REC-FIRMA-INVALIDA": return "La modalidad de firma no es válida.";
    default: return "No se pudo completar la operación.";
  }
}

export async function emitirRecibo(form: FormData): Promise<void> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  const lineaId = Number(form.get("lineaId"));
  if (!actor?.permisos.has("recibos:emitir") || !Number.isSafeInteger(lineaId) || lineaId < 1) {
    volver("No tenés permiso para emitir recibos.");
  }
  try {
    await liquidacion.emitirRecibo(actor, lineaId);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    volver(mensajeError(error.codigo));
  }
  revalidatePath(RUTA);
  volver();
}

export async function registrarEntrega(form: FormData): Promise<void> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  const reciboId = Number(form.get("reciboId"));
  const medioRaw = form.get("medio");
  const firmaRaw = form.get("firmaModalidad");
  const incidenciaRaw = form.get("incidencia");
  if (!actor?.permisos.has("recibos:emitir") || !Number.isSafeInteger(reciboId) || reciboId < 1
      || (medioRaw !== "CORREO" && medioRaw !== "PAPEL")
      || (firmaRaw !== "SIN_FIRMA" && firmaRaw !== "ESCRITA")) {
    volver("Revisá el medio y la modalidad de firma elegidos.");
  }
  try {
    await liquidacion.registrarEntregaManual(actor, reciboId, {
      medio: medioRaw,
      firmaModalidad: firmaRaw,
      incidencia: typeof incidenciaRaw === "string" && incidenciaRaw.trim() ? incidenciaRaw.trim() : null,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    volver(mensajeError(error.codigo));
  }
  revalidatePath(RUTA);
  volver();
}
