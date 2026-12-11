import { DomainError } from "@/domain/shared/DomainError";

/**
 * M2.3 (UC-43 · RN-LIQ-26): validación de un recargo de horas por tipo de día.
 * La tasa va en milésimas de punto porcentual (50 % = 50000, tope 100 %).
 * Valores iniciales del art. 201 LCT 20.744 cargados al crear la empresa, con
 * advertencia de validación del contador.
 */

export type TipoRecargoHoras = "HABIL" | "SABADO" | "DOMINGO" | "FERIADO";

export type RecargoHorasNuevo = {
  readonly empresaId: number;
  readonly tipo: TipoRecargoHoras;
  readonly milesimas: number;
  readonly vigenteDesde: string;
  readonly motivo?: string;
};

const TIPOS: readonly TipoRecargoHoras[] = ["HABIL", "SABADO", "DOMINGO", "FERIADO"];
const regexFechaISO = /^\d{4}-\d{2}-\d{2}$/;

export function validarRecargoHoras(datos: RecargoHorasNuevo): RecargoHorasNuevo {
  if (!TIPOS.includes(datos.tipo)) throw new DomainError("LIQ-RECARGO-INVALIDO", { tipo: datos.tipo });
  if (!Number.isInteger(datos.milesimas) || datos.milesimas < 0 || datos.milesimas > 100000) {
    throw new DomainError("LIQ-RECARGO-INVALIDO", { milesimas: datos.milesimas });
  }
  if (!regexFechaISO.test(datos.vigenteDesde)) throw new DomainError("HOR-FECHA-INVALIDA", { fecha: datos.vigenteDesde });
  return { ...datos, motivo: datos.motivo?.trim() || undefined };
}
