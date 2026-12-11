import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import {
  validarConfiguracionPresentismo, type ConfiguracionPresentismo,
} from "@/domain/liquidacion/Presentismo";
import type { IdDe } from "@/domain/shared/Ids";

/**
 * UC-45 · RN-LIQ-38: configurar el presentismo por categoría y vigencia con
 * su ejemplo previo; UC-46 · RN-LIQ-39: RRHH aplica, descarta o revierte la
 * propuesta en el borrador, con auditoría. La pendiente bloquea el envío.
 */
export function crearConfigurarPresentismo(registro: {
  configurar(actor: ContextoUsuario, datos: ConfiguracionPresentismo): Promise<void>;
}) {
  return async (actor: ContextoUsuario, datos: ConfiguracionPresentismo): Promise<void> => {
    exigirPermiso(actor, "conceptos:administrar");
    const validada = validarConfiguracionPresentismo(datos);
    await registro.configurar(actor, validada);
  };
}

export function crearConsultarPresentismos(registro: {
  consultar(actor: ContextoUsuario): Promise<unknown>;
}) {
  return (actor: ContextoUsuario) => {
    exigirPermiso(actor, "conceptos:administrar");
    return registro.consultar(actor);
  };
}

export type DecisionPresentismo = "APLICAR" | "DESCARTAR" | "REVERTIR";

export function crearDecidirPresentismo(registro: {
  decidir(
    actor: ContextoUsuario,
    datos: { planillaId: IdDe<"Planilla">; empleadoId: number; accion: DecisionPresentismo; motivo: string | null },
  ): Promise<void>;
}) {
  return async (
    actor: ContextoUsuario,
    datos: { planillaId: IdDe<"Planilla">; empleadoId: number; accion: DecisionPresentismo; motivo: string | null },
  ): Promise<void> => {
    exigirPermiso(actor, "planilla:generar");
    if (datos.accion !== "APLICAR" && datos.accion !== "DESCARTAR" && datos.accion !== "REVERTIR") {
      throw new DomainError("LIQ-PRESENTISMO-ESTADO-INVALIDO");
    }
    const motivo = datos.motivo?.trim() ? datos.motivo.trim() : null;
    await registro.decidir(actor, { ...datos, motivo });
  };
}
