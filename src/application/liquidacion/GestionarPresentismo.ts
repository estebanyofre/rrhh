import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import {
  validarConfiguracionPresentismo,
  type BasePresentismo, type ConfiguracionPresentismo, type CriterioPresentismo,
  type EfectoPresentismo, type FormaPresentismo, type ProrrateoPresentismo,
} from "@/domain/liquidacion/Presentismo";
import { esFechaCalendarioValida } from "@/domain/liquidacion/SeleccionVigenciasLiquidacion";
import type { IdDe } from "@/domain/shared/Ids";

/**
 * UC-45 · RN-LIQ-38: configurar el presentismo por categoría y vigencia con
 * su ejemplo previo; UC-46 · RN-LIQ-39: RRHH aplica la reducción, paga el
 * premio íntegro, descarta o revierte la propuesta en el borrador, con
 * auditoría. La pendiente bloquea el envío. TK-67: las configuraciones
 * nuevas eligen efecto y unidad de prorrateo; quien no manda esos campos
 * conserva el criterio anterior.
 */
export type ConfiguracionPresentismoEntrada = Omit<
  ConfiguracionPresentismo, "efecto" | "prorrateoPor" | "criterio"
> & {
  readonly efecto?: EfectoPresentismo;
  readonly prorrateoPor?: ProrrateoPresentismo;
  readonly criterio?: CriterioPresentismo;
};

export function crearConfigurarPresentismo(registro: {
  configurar(actor: ContextoUsuario, datos: ConfiguracionPresentismo): Promise<void>;
}) {
  return async (actor: ContextoUsuario, datos: ConfiguracionPresentismoEntrada): Promise<void> => {
    exigirPermiso(actor, "conceptos:administrar");
    const validada = validarConfiguracionPresentismo(datos as ConfiguracionPresentismo);
    await registro.configurar(actor, validada);
  };
}

export interface PresentismoVista {
  readonly id: number;
  readonly categoriaId: number;
  readonly categoriaNombre: string;
  readonly modalidad: "MENSUAL" | "HORARIA";
  readonly forma: FormaPresentismo;
  readonly base: BasePresentismo;
  /** Milésimas de punto porcentual: 5 % = 5000. */
  readonly tasa: number | null;
  readonly montoCentavos: number | null;
  readonly efecto: EfectoPresentismo;
  readonly prorrateoPor: ProrrateoPresentismo;
  readonly criterio: CriterioPresentismo;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
  readonly activo: boolean;
}

export function crearConsultarPresentismos(registro: {
  consultar(actor: ContextoUsuario): Promise<readonly PresentismoVista[]>;
}) {
  return (actor: ContextoUsuario) => {
    exigirPermiso(actor, "conceptos:administrar");
    return registro.consultar(actor);
  };
}

export type DecisionPresentismo = "APLICAR" | "PAGAR_INTEGRO" | "DESCARTAR" | "REVERTIR";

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
    if (datos.accion !== "APLICAR" && datos.accion !== "PAGAR_INTEGRO" &&
        datos.accion !== "DESCARTAR" && datos.accion !== "REVERTIR") {
      throw new DomainError("LIQ-PRESENTISMO-ESTADO-INVALIDO");
    }
    const motivo = datos.motivo?.trim() ? datos.motivo.trim() : null;
    await registro.decidir(actor, { ...datos, motivo });
  };
}

/**
 * TK-67: una tardanza o salida anticipada registrada y confirmada cuenta en
 * el prorrateo por horas del presentismo. Se registra con el permiso de
 * faltas; Finanzas conserva solo la configuración (`conceptos:administrar`).
 */
export type TipoIncidenciaPresentismo = "TARDANZA" | "SALIDA_ANTICIPADA";
export type EstadoIncidenciaPresentismo = "CONFIRMADA" | "PENDIENTE";

export interface IncidenciaPresentismo {
  readonly empleadoId: number;
  /** ISO YYYY-MM-DD. */
  readonly fecha: string;
  readonly tipo: TipoIncidenciaPresentismo;
  readonly minutos: number;
  readonly estado: EstadoIncidenciaPresentismo;
  readonly motivo: string | null;
}

export function crearRegistrarIncidenciaPresentismo(registro: {
  registrar(actor: ContextoUsuario, datos: IncidenciaPresentismo): Promise<void>;
}) {
  return async (actor: ContextoUsuario, datos: IncidenciaPresentismo): Promise<void> => {
    exigirPermiso(actor, "faltas:registrar");
    if (!Number.isSafeInteger(datos.empleadoId) || datos.empleadoId < 1 ||
        !esFechaCalendarioValida(datos.fecha) ||
        (datos.tipo !== "TARDANZA" && datos.tipo !== "SALIDA_ANTICIPADA") ||
        (datos.estado !== "CONFIRMADA" && datos.estado !== "PENDIENTE") ||
        !Number.isSafeInteger(datos.minutos) || datos.minutos < 1 || datos.minutos > 1440) {
      throw new DomainError("LIQ-PRESENTISMO-VALOR-INVALIDO");
    }
    const motivo = datos.motivo?.trim() ? datos.motivo.trim() : null;
    await registro.registrar(actor, { ...datos, motivo });
  };
}
