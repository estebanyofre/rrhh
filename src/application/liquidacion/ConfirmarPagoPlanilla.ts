import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { esFechaCalendarioValida } from "@/domain/liquidacion/SeleccionVigenciasLiquidacion";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";

export function crearConfirmarPagoPlanilla(registro: {
  confirmarPago(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, fecha: string): Promise<void>;
}) {
  return (actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, fecha: string) => {
    exigirPermiso(actor, "planilla:pagar");
    if (!esFechaCalendarioValida(fecha)) throw new DomainError("LIQ-FECHA-PAGO-INVALIDA");
    return registro.confirmarPago(actor, periodo, fecha);
  };
}
