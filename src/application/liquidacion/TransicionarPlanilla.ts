import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { IdDe } from "@/domain/shared/Ids";

export type TransicionPlanilla = "ENVIAR" | "DEVOLVER";

export function crearTransicionarPlanilla(registro: {
  transicionar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, accion: TransicionPlanilla, motivo?: string): Promise<void>;
}) {
  return (actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, accion: TransicionPlanilla, motivo?: string) => {
    exigirPermiso(actor, accion === "ENVIAR" ? "planilla:enviar" : "planilla:devolver");
    return registro.transicionar(actor, periodo, accion, motivo);
  };
}
