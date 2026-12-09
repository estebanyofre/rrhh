import { DomainError } from "@/domain/shared/DomainError";

export type EstadoPlanilla = "BORRADOR" | "ENVIADA_A_FINANZAS" | "PAGADA";

/** RN-LIQ-23: solo un borrador sin bloqueos puede enviarse. */
export function enviarPlanilla(estado: EstadoPlanilla, lineasBloqueadas: number): EstadoPlanilla {
  if (estado !== "BORRADOR") throw new DomainError("LIQ-TRANSICION-INVALIDA");
  if (!Number.isSafeInteger(lineasBloqueadas) || lineasBloqueadas < 0) {
    throw new RangeError("La cantidad de líneas bloqueadas debe ser un entero no negativo.");
  }
  if (lineasBloqueadas > 0) throw new DomainError("LIQ-LINEAS-BLOQUEADAS", { lineasBloqueadas });
  return "ENVIADA_A_FINANZAS";
}

/** RN-LIQ-24: devolver una planilla enviada requiere motivo. */
export function devolverPlanilla(estado: EstadoPlanilla, motivo: string) {
  if (estado !== "ENVIADA_A_FINANZAS") throw new DomainError("LIQ-TRANSICION-INVALIDA");
  const limpio = motivo.trim();
  if (!limpio) throw new DomainError("LIQ-MOTIVO-REQUERIDO");
  return { estado: "BORRADOR" as const, motivo: limpio };
}

/** RN-LIQ-25: el pago solo se confirma desde enviada a Finanzas. */
export function pagarPlanilla(estado: EstadoPlanilla): EstadoPlanilla {
  if (estado !== "ENVIADA_A_FINANZAS") throw new DomainError("LIQ-TRANSICION-INVALIDA");
  return "PAGADA";
}
