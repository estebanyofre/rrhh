import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import {
  segmentosDeTramoEfectivo,
  validarConfirmacionFeriado,
  validarCorreccionDiaCalendario,
  validarDiaCalendario,
  validarRangoCalendario,
  type ConfirmacionFeriadoNueva,
  type CorreccionDiaCalendario,
  type DiaCalendarioNuevo,
  type EstadoConfirmacionFeriado,
  type TipoCalendario,
  type TramoEfectivo,
} from "@/domain/liquidacion/CalendarioFeriados";
import { DomainError } from "@/domain/shared/DomainError";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type { ResultadoPreparacionConfirmacionMcp } from "@/application/personal/RegistrarBajaEmpleado";
import type { EmpleadoId } from "@/domain/shared/Ids";

export type {
  ConfirmacionFeriadoNueva,
  CorreccionDiaCalendario,
  DiaCalendarioNuevo,
  EstadoConfirmacionFeriado,
  TipoCalendario,
  TramoEfectivo,
};

/**
 * TK-68 · UC-75 (RN-LIQ-47): un día del calendario de la empresa activa.
 * `fecha` es ISO YYYY-MM-DD; la interfaz lo muestra e ingresa como DD/MM/YYYY.
 */
export interface DiaCalendarioVista {
  readonly id: number;
  readonly fecha: string;
  readonly nombre: string;
  readonly tipo: TipoCalendario;
  /** TK-103 · RN-LIQ-54: solo puede ser `true` en un día no laborable. */
  readonly pagaSiNoTrabaja: boolean;
}

/**
 * TK-68 · UC-76 (RN-LIQ-48): la confirmación de tramos efectivos de un
 * empleado en un feriado nacional. `estado` es `CONFIRMADA_CON_TRABAJO` con
 * tramos, o `CONFIRMADA_SIN_TRABAJO` si se confirmó que no trabajó; sin fila
 * guardada la consulta devuelve `null` (`SIN_CONFIRMAR`). El horario previsto
 * no forma parte de esta vista: es una sugerencia que compone quien integra
 * la pantalla y nunca acredita trabajo por sí solo.
 */
export interface ConfirmacionFeriadoVista {
  readonly confirmacionId: number;
  readonly empleadoId: EmpleadoId;
  readonly calendarioId: number;
  readonly fecha: string;
  readonly tipo: TipoCalendario;
  readonly nombre: string;
  readonly tramos: readonly TramoEfectivo[];
  readonly minutosEfectivos: number;
  readonly estado: Exclude<EstadoConfirmacionFeriado, "SIN_CONFIRMAR">;
  readonly motivo: string;
  /** Usuario que confirmó o corrigió por última vez. */
  readonly confirmadoPor: ContextoUsuario["id"];
  /** ISO 8601 de la última confirmación o corrección. */
  readonly confirmadoEn: string;
}

/**
 * TK-68: puerto del calendario por empresa y de la confirmación de tramos.
 * La implementación es transaccional y vuelve a verificar permiso, empresa y
 * reglas en la base; estos casos de uso verifican el permiso y validan el
 * dominio antes de persistir.
 */
export interface ResultadoGuardadoDiaMcp extends DiaCalendarioVista {
  readonly repetida: boolean;
}

export type ResultadoCorregidoDiaMcp = ResultadoGuardadoDiaMcp;

export interface ResultadoEliminadoDiaMcp extends DiaCalendarioVista {
  readonly eliminado: true;
  readonly repetida: boolean;
}

export interface ResultadoConfirmacionFeriadoMcp {
  readonly confirmacionId: number;
  readonly empleadoId: EmpleadoId;
  readonly calendarioId: number;
  readonly estado: EstadoConfirmacionFeriado;
  readonly repetida: boolean;
}

export interface RegistroCalendarioFeriados {
  guardarDia(actor: ContextoUsuario, datos: DiaCalendarioNuevo): Promise<void>;
  guardarDiaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DiaCalendarioNuevo,
  ): Promise<ResultadoGuardadoDiaMcp>;
  corregirDiaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: number, datos: CorreccionDiaCalendario,
  ): Promise<ResultadoCorregidoDiaMcp>;
  eliminarDiaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: number,
  ): Promise<ResultadoEliminadoDiaMcp>;
  corregirDia(actor: ContextoUsuario, id: number, datos: CorreccionDiaCalendario): Promise<void>;
  eliminarDia(actor: ContextoUsuario, id: number): Promise<void>;
  consultarCalendario(actor: ContextoUsuario, desde: string, hasta: string): Promise<readonly DiaCalendarioVista[]>;
  guardarConfirmacion(actor: ContextoUsuario, datos: ConfirmacionFeriadoNueva): Promise<void>;
  prepararConfirmacionMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: ConfirmacionFeriadoNueva,
  ): Promise<ResultadoPreparacionConfirmacionMcp>;
  ejecutarConfirmacionMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number, datos: ConfirmacionFeriadoNueva,
  ): Promise<ResultadoConfirmacionFeriadoMcp>;
  consultarConfirmacion(
    actor: ContextoUsuario,
    empleadoId: EmpleadoId,
    calendarioId: number,
  ): Promise<ConfirmacionFeriadoVista | null>;
  consultarConfirmaciones(
    actor: ContextoUsuario,
    calendarioId: number,
  ): Promise<readonly ConfirmacionFeriadoVista[]>;
}

/** TK-68 · UC-75: carga un feriado nacional o día no laborable en el calendario de la empresa. */
export function crearGuardarDiaCalendario(registro: Pick<RegistroCalendarioFeriados, "guardarDia">) {
  return async (actor: ContextoUsuario, datos: DiaCalendarioNuevo): Promise<void> => {
    exigirPermiso(actor, "feriados:administrar");
    await registro.guardarDia(actor, validarDiaCalendario(datos));
  };
}

/**
 * TK-89 · UC-75 por MCP: guarda el día, la reclamación de idempotencia y la
 * auditoría en la misma transacción. La implementación devuelve el resultado
 * confirmado por esa transacción o marca `repetida` si la clave ya existía.
 */
export function crearGuardarDiaCalendarioMcp(
  registro: Pick<RegistroCalendarioFeriados, "guardarDiaMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DiaCalendarioNuevo,
  ): Promise<ResultadoGuardadoDiaMcp> => {
    exigirPermiso(actor, "feriados:administrar");
    return registro.guardarDiaMcp(actor, sello, validarDiaCalendario(datos));
  };
}

/** TK-89 · UC-75 por MCP: corrige con reclamo, negocio y auditoría en la tx. */
export function crearCorregirDiaCalendarioMcp(
  registro: Pick<RegistroCalendarioFeriados, "corregirDiaMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: number, datos: CorreccionDiaCalendario,
  ): Promise<ResultadoCorregidoDiaMcp> => {
    exigirPermiso(actor, "feriados:administrar");
    return registro.corregirDiaMcp(actor, sello, id, validarCorreccionDiaCalendario(datos));
  };
}

/** TK-89 · UC-75 por MCP: elimina el día sin confirmaciones, con reclamo atómico. */
export function crearEliminarDiaCalendarioMcp(
  registro: Pick<RegistroCalendarioFeriados, "eliminarDiaMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: number,
  ): Promise<ResultadoEliminadoDiaMcp> => {
    exigirPermiso(actor, "feriados:administrar");
    return registro.eliminarDiaMcp(actor, sello, id);
  };
}

/** TK-68 · UC-75: corrige nombre y tipo de un día cargado (la fecha no cambia). */
export function crearCorregirDiaCalendario(registro: Pick<RegistroCalendarioFeriados, "corregirDia">) {
  return async (actor: ContextoUsuario, id: number, datos: CorreccionDiaCalendario): Promise<void> => {
    exigirPermiso(actor, "feriados:administrar");
    await registro.corregirDia(actor, id, validarCorreccionDiaCalendario(datos));
  };
}

/** TK-68 · UC-75: quita un día del calendario; la base lo bloquea si ya tiene confirmaciones. */
export function crearEliminarDiaCalendario(registro: Pick<RegistroCalendarioFeriados, "eliminarDia">) {
  return async (actor: ContextoUsuario, id: number): Promise<void> => {
    exigirPermiso(actor, "feriados:administrar");
    await registro.eliminarDia(actor, id);
  };
}

/** TK-68 · UC-75: consulta el calendario de la empresa activa en un rango inclusivo. */
export function crearConsultarCalendario(registro: Pick<RegistroCalendarioFeriados, "consultarCalendario">) {
  return async (actor: ContextoUsuario, desde: string, hasta: string) => {
    exigirPermiso(actor, "feriados:administrar");
    const rango = validarRangoCalendario(desde, hasta);
    return registro.consultarCalendario(actor, rango.desde, rango.hasta);
  };
}

/**
 * TK-68 · UC-76: confirma o corrige los tramos efectivamente trabajados en un
 * feriado nacional. Sin tramos confirma «no trabajó»; cada guardado reemplaza
 * los tramos anteriores en una sola transacción, con motivo y auditoría.
 */
export function crearGuardarConfirmacionFeriado(registro: Pick<RegistroCalendarioFeriados, "guardarConfirmacion">) {
  return async (actor: ContextoUsuario, datos: ConfirmacionFeriadoNueva): Promise<void> => {
    exigirPermiso(actor, "feriados:administrar");
    await registro.guardarConfirmacion(actor, validarConfirmacionFeriado(datos));
  };
}

/** TK-89 · UC-76 por MCP: prepara para aprobación web; no acredita trabajo por sí sola. */
export function crearPrepararConfirmacionFeriadoMcp(
  registro: Pick<RegistroCalendarioFeriados, "prepararConfirmacionMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: ConfirmacionFeriadoNueva,
  ): Promise<ResultadoPreparacionConfirmacionMcp> => {
    exigirPermiso(actor, "feriados:administrar");
    return registro.prepararConfirmacionMcp(actor, sello, validarConfirmacionFeriado(datos));
  };
}

/** TK-89 · UC-76 por MCP: ejecuta solo una confirmación web vigente. */
export function crearEjecutarConfirmacionFeriadoMcp(
  registro: Pick<RegistroCalendarioFeriados, "ejecutarConfirmacionMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number, datos: ConfirmacionFeriadoNueva,
  ): Promise<ResultadoConfirmacionFeriadoMcp> => {
    exigirPermiso(actor, "feriados:administrar");
    return registro.ejecutarConfirmacionMcp(actor, sello, confirmacionId, validarConfirmacionFeriado(datos));
  };
}

/** TK-68 · UC-76: consulta la confirmación de un empleado en un feriado; `null` si aún no confirmó. */
export function crearConsultarConfirmacionFeriado(
  registro: Pick<RegistroCalendarioFeriados, "consultarConfirmacion">,
) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId, calendarioId: number) => {
    exigirPermiso(actor, "feriados:administrar");
    return registro.consultarConfirmacion(actor, empleadoId, calendarioId);
  };
}

/**
 * TK-103 (ronda 2) · UC-76 confirmación masiva: prepara la jornada programada
 * de un día del calendario para una lista de empleados, sin la excepción de
 * ese día. La implementación de `jornadaSinExcepcionDelDia` resuelve el
 * horario del legajo en la infraestructura; este caso de uso solo orquesta
 * (permiso, motivo, salteos y una única escritura transaccional).
 */
export interface LectorDiaCalendarioMasivo {
  diaCalendario(actor: ContextoUsuario, calendarioId: number): Promise<DiaCalendarioVista | null>;
  jornadaSinExcepcionDelDia(
    actor: ContextoUsuario, empleadoId: EmpleadoId, fecha: string,
  ): Promise<{ readonly tramos: readonly TramoEfectivo[] }>;
}

export interface RegistroConfirmacionMasiva {
  consultarConfirmacion(
    actor: ContextoUsuario, empleadoId: EmpleadoId, calendarioId: number,
  ): Promise<ConfirmacionFeriadoVista | null>;
  /** Guarda todas en una sola transacción (una llamada = un commit). */
  guardarConfirmaciones(
    actor: ContextoUsuario, datos: readonly ConfirmacionFeriadoNueva[],
  ): Promise<void>;
}

export interface DatosConfirmacionMasiva {
  readonly calendarioId: number;
  readonly empleadoIds: readonly EmpleadoId[];
  readonly motivo: string;
  /** Con `false` (default) quien ya confirmó se informa y se saltea; con `true` se vuelve a confirmar. */
  readonly reemplazar?: boolean;
}

export interface ResultadoConfirmacionMasiva {
  readonly confirmadas: readonly EmpleadoId[];
  readonly sinJornada: readonly EmpleadoId[];
  readonly yaConfirmadas: readonly EmpleadoId[];
}

/**
 * TK-103 · UC-76 (confirmación masiva): dado un día del calendario, confirma
 * para cada empleado los tramos de su jornada programada ese día sin la
 * excepción del día especial, con motivo obligatorio, en una sola
 * transacción auditada. Quien no tiene jornada ese día se informa y se
 * saltea; quien ya tiene confirmación no se pisa salvo `reemplazar`.
 */
export function crearConfirmarMasivamenteJornada(
  lector: LectorDiaCalendarioMasivo,
  registro: RegistroConfirmacionMasiva,
) {
  return async (
    actor: ContextoUsuario, datos: DatosConfirmacionMasiva,
  ): Promise<ResultadoConfirmacionMasiva> => {
    exigirPermiso(actor, "feriados:administrar");
    const motivo = datos.motivo.trim();
    if (motivo === "") throw new DomainError("FER-CONFIRMACION-MOTIVO-REQUERIDO");
    const dia = await lector.diaCalendario(actor, datos.calendarioId);
    if (!dia) throw new DomainError("FER-CALENDARIO-NO-ENCONTRADO", { calendarioId: datos.calendarioId });

    const confirmadas: EmpleadoId[] = [];
    const sinJornada: EmpleadoId[] = [];
    const yaConfirmadas: EmpleadoId[] = [];
    const nuevas: ConfirmacionFeriadoNueva[] = [];
    for (const empleadoId of [...new Set(datos.empleadoIds)]) {
      const existente = await registro.consultarConfirmacion(actor, empleadoId, datos.calendarioId);
      if (existente !== null && datos.reemplazar !== true) {
        yaConfirmadas.push(empleadoId);
        continue;
      }
      const jornada = await lector.jornadaSinExcepcionDelDia(actor, empleadoId, dia.fecha);
      if (jornada.tramos.length === 0) {
        sinJornada.push(empleadoId);
        continue;
      }
      nuevas.push(validarConfirmacionFeriado({
        empleadoId, calendarioId: datos.calendarioId, tramos: jornada.tramos, motivo,
      }));
      confirmadas.push(empleadoId);
    }
    if (nuevas.length > 0) {
      await registro.guardarConfirmaciones(actor, nuevas);
    }
    return { confirmadas, sinJornada, yaConfirmadas };
  };
}

/** TK-68 · UC-76: lista las confirmaciones guardadas de un feriado. */
export function crearConsultarConfirmacionesFeriado(
  registro: Pick<RegistroCalendarioFeriados, "consultarConfirmaciones">,
) {
  return async (actor: ContextoUsuario, calendarioId: number) => {
    exigirPermiso(actor, "feriados:administrar");
    return registro.consultarConfirmaciones(actor, calendarioId);
  };
}

/** Minutos de trabajo confirmado atribuibles a una fecha calendario de feriado. */
export interface MinutosFeriadoAtribuidos {
  readonly empleadoId: EmpleadoId;
  readonly fecha: string;
  readonly minutos: number;
}

/**
 * TK-68 · RN-LIQ-48: cada feriado toma únicamente el trabajo confirmado
 * para esa fecha, hasta medianoche. Si el día siguiente también es
 * feriado, su propia confirmación rige los minutos de ese día.
 */
export function minutosAtribuidosPorFecha(
  confirmaciones: readonly ConfirmacionFeriadoVista[],
): readonly MinutosFeriadoAtribuidos[] {
  return confirmaciones
    .filter((confirmacion) => confirmacion.estado === "CONFIRMADA_CON_TRABAJO")
    .map(({ empleadoId, fecha, tramos }) => ({
      empleadoId,
      fecha,
      minutos: tramos.reduce((total, tramo) => {
        const [segmento] = segmentosDeTramoEfectivo(tramo);
        return total + (segmento ? segmento.fin - segmento.inicio : 0);
      }, 0),
    }))
    .filter((atribuido) => atribuido.minutos > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha)
      || Number(a.empleadoId) - Number(b.empleadoId));
}
