"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

const RUTA = "/liquidacion/servicios";

function volver(error?: string): never {
  redirect(error ? `${RUTA}?error=${encodeURIComponent(error)}` : RUTA);
}

function mensajeError(codigo: string): string {
  switch (codigo) {
    case "AUT-SIN-PERMISO": return "No tenés permiso para registrar pagos de servicios.";
    case "EMP-NO-ENCONTRADO": return "No se encontró ese empleado.";
    case "MIX-SERVICIO-SIN-VALIDACION": return "Ese legajo no tiene una validación de servicio independiente vigente en esa fecha.";
    case "MIX-IMPORTE-INVALIDO": return "El importe tiene que ser mayor que cero.";
    case "SER-COMPROBANTE-REQUERIDO": return "Completá el tipo y el número de comprobante y el concepto.";
    default: return "No se pudo registrar el pago.";
  }
}

/** UC-93: alta de un pago del circuito separado (importe en pesos → centavos). */
export async function registrarPago(form: FormData): Promise<void> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("servicios:registrar")) volver("No tenés permiso para registrar pagos de servicios.");
  const empleadoId = Number(form.get("empleadoId"));
  const fecha = typeof form.get("fecha") === "string" ? (form.get("fecha") as string) : "";
  const importePesos = Number(form.get("importe"));
  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor : "";
  };
  if (!Number.isSafeInteger(empleadoId) || empleadoId < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)
      || !Number.isFinite(importePesos)) {
    volver("Revisá el empleado, la fecha y el importe.");
  }
  try {
    await liquidacion.registrarPagoServicio(actor, {
      empleadoId: idDe<"Empleado">(empleadoId),
      fecha,
      importeCentavos: Math.round(importePesos * 100),
      comprobanteTipo: texto("comprobanteTipo"),
      comprobanteNumero: texto("comprobanteNumero"),
      concepto: texto("concepto"),
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    volver(mensajeError(error.codigo));
  }
  revalidatePath(RUTA);
  volver();
}
