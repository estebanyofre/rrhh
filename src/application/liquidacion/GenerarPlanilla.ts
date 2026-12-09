import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { IdDe } from "@/domain/shared/Ids";

export interface ResumenGeneracionPlanilla {
  readonly planillaId: IdDe<"Planilla">;
  readonly bloqueadas: number;
  readonly advertencias: number;
}

/** UC-30: la implementación del puerto debe garantizar la generación atómica. */
export function crearGenerarPlanilla(registro: {
  generar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">): Promise<ResumenGeneracionPlanilla>;
}) {
  return async (actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">) => {
    exigirPermiso(actor, "planilla:generar");
    return registro.generar(actor, periodo);
  };
}
