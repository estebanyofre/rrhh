import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";

export type CambioLineaPlanilla = { empleadoId: EmpleadoId } & (
  | { tipo: "AJUSTE"; descripcion: string; centavos: number }
  | { tipo: "FORMA_PAGO"; formaPagoId: number }
);

/** UC-31: valida el cambio antes de recalcular el borrador. */
export function crearEditarLineaPlanilla(registro: {
  generar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, cambio: CambioLineaPlanilla): Promise<unknown>;
}) {
  return async (actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, cambio: CambioLineaPlanilla) => {
    exigirPermiso(actor, "planilla:generar");
    if (cambio.tipo === "AJUSTE" && (!cambio.descripcion.trim() || !Number.isSafeInteger(cambio.centavos) ||
      cambio.centavos === 0 || Math.abs(cambio.centavos) > 999999999999)) {
      throw new DomainError("LIQ-AJUSTE-INVALIDO");
    }
    return registro.generar(actor, periodo, cambio.tipo === "AJUSTE" ? { ...cambio, descripcion: cambio.descripcion.trim() } : cambio);
  };
}
