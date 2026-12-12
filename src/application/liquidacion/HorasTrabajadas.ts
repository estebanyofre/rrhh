import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { validarHorasTrabajadas } from "@/domain/liquidacion/HorasTrabajadas";
import { calcularPropuestaHoras, type PropuestaHorasEmpleado, type TipoRecargo } from "@/domain/liquidacion/PropuestaHoras";
import { calcularJornadasProgramadas, type JornadaFecha } from "@/domain/personal/JornadasProgramadas";
import type { VigenciaHorario } from "@/domain/personal/Horario";
import {
  calcularHorasExtraEmpleado,
  configuracionHorasExtraParaCalculo,
  type ConfiguracionCategoriaHorasExtra,
} from "./HorasExtraLiquidacion";
import type { EmpleadoId } from "@/domain/shared/Ids";
import { idDe } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";

const empleadoIdDe = (valor: number): EmpleadoId => idDe<"Empleado">(valor);

/**
 * UC-29 v2 (M2.3): horas trabajadas por período — propuesta, detalle diario,
 * confirmación y corrección con motivo y auditoría.
 *
 * La propuesta es una ESTIMACIÓN basada en el horario y los datos registrados
 * (RN-LIQ-27): jornadas dentro de fechas activas, vacaciones aprobadas y
 * feriados pagables que mantienen programación, faltas según su condición
 * guardada (RN-LIQ-28) y adicionales con su categoría de recargo (RN-LIQ-26).
 * Las horas son decimales exactas (RN-LIQ-29). La entrada de importes a la
 * planilla se define en M4.1/M4.2.
 */

export interface FilaHorasPeriodo {
  readonly empleadoId: number;
  readonly empresaId: number;
  readonly legajo: string;
  readonly nombreCompleto: string;
  readonly categoria: string | null;
  readonly modalidad: "MENSUAL" | "HORARIA" | null;
  readonly precioHoraCentavos: number | null;
  readonly fechaIngreso: string;
  readonly fechaEgreso: string | null;
  readonly faltas: readonly {
    readonly fechaDesde: string; readonly fechaHasta: string;
    readonly descuentaSueldo: boolean;
    readonly estadoJustificacion: "SIN_JUSTIFICAR" | "PENDIENTE_REVISION" | "JUSTIFICADA" | "RECHAZADA";
  }[];
  readonly adicionales: readonly { readonly fecha: string; readonly minutos: number | null; readonly tramo: { readonly desde: number; readonly hasta: number } | null }[];
  readonly vacaciones: readonly { readonly fechaDesde: string; readonly fechaHasta: string }[];
  readonly carga: { readonly horas: number; readonly origen: "HORARIO" | "MANUAL"; readonly motivo: string | null;
    readonly corregidoPor: string | null; readonly corregidoEn: string | null } | null;
  readonly pagada: boolean;
  /** TK-67: categoría vigente y precio mensual para la base de las horas extra. */
  readonly categoriaId?: number | null;
  readonly precioMensualCentavos?: number | null;
  readonly horasExtraConfiguracion?: (ConfiguracionCategoriaHorasExtra & {
    readonly modalidadCategoria?: "MENSUAL" | "HORARIA";
  }) | null;
}

/**
 * TK-67 · RN-LIQ-26: desglose de horas extra del período sobre el trabajo
 * efectivo (jornadas trabajadas + adicionales). `importeBrutoCentavos` es
 * lo que entra a la planilla: completo en mensual, solo el recargo en
 * horaria (la carga ya incluye esas horas). SIN_DETALLE pide el detalle
 * que falta (horario, tramo o recargo) en vez de estimar.
 */
export interface HorasExtraVista {
  readonly estado: "OK" | "SIN_CONFIGURACION" | "SIN_DETALLE";
  readonly motivo: "SIN_HORARIO" | "DETALLE_INVALIDO" | "SIN_PRECIO" | "CARGA_INSUFICIENTE" | null;
  readonly criterio: "DIARIO" | "MENSUAL" | null;
  readonly umbralMinutos: number | null;
  readonly minutosEfectivos: number;
  readonly minutosExtra: number;
  readonly horasExtra: number;
  readonly valorHoraBaseCentavos: number | null;
  readonly detallePorRecargo: readonly {
    readonly tipo: TipoRecargo; readonly minutosExtra: number; readonly horasExtra: number;
    readonly milesimas: number; readonly importeCentavos: number;
    /** Porción que entra al bruto por este tipo (en horaria, solo el recargo). */
    readonly importeBrutoCentavos: number;
  }[];
  readonly detallePorFecha: readonly {
    readonly fecha: string; readonly minutosEfectivos: number; readonly minutosExtra: number;
  }[];
  readonly importeExtraCentavos: number;
  readonly importeBrutoCentavos: number;
}

export interface RecargoConImporte {
  readonly tipo: TipoRecargo;
  readonly horas: number;
  readonly milesimas: number;
  /** Importe propuesto a centavos, solo modalidad horaria con precio vigente. */
  readonly importeCentavos: number | null;
}

export interface PropuestaVista {
  readonly horasPagables: number;
  readonly horasAdicionales: number;
  readonly horasPropuestas: number;
  readonly recargoHoras: readonly RecargoConImporte[];
  /** Siempre verdadera: es una estimación, no acredita asistencia real. */
  readonly esEstimacion: boolean;
  /** Importe propuesto de adicionales; solo modalidad horaria con precio. */
  readonly importeAdicionalesCentavos: number | null;
}

export type EstadoHorasEmpleado = "PENDIENTE" | "CONFIRMADA" | "CORREGIDA" | "SIN_HORARIO_MANUAL";

export interface ResumenHorasEmpleado {
  readonly empleadoId: number;
  readonly legajo: string;
  readonly nombreCompleto: string;
  readonly categoria: string | null;
  readonly modalidad: "MENSUAL" | "HORARIA" | null;
  readonly propuesta: PropuestaVista | null;
  readonly guardado: { readonly horas: number; readonly origen: "HORARIO" | "MANUAL";
    readonly motivo: string | null; readonly corregidoEn: string | null } | null;
  readonly estado: EstadoHorasEmpleado;
  /** La propuesta cambió desde que se confirmó la carga (RN-LIQ-30). */
  readonly desfasado: boolean;
  /** El período tiene planilla pagada: horas congeladas (RN-LIQ-32). */
  readonly pagadaCongelada: boolean;
  readonly importeAdicionalesCentavos: number | null;
  /** TK-67: desglose de horas extra por criterio y recargo (RN-LIQ-26). */
  readonly horasExtra: HorasExtraVista;
}

export interface LectorHorasTrabajadas {
  datosPeriodo(actor: ContextoUsuario, anio: number, mes: number): Promise<readonly FilaHorasPeriodo[]>;
  horariosDeEmpleado(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<readonly VigenciaHorario[]>;
  recargosVigentes(actor: ContextoUsuario, empresaId: number): Promise<readonly { tipo: TipoRecargo; milesimas: number }[]>;
}

function rangoDeMes(anio: number, mes: number): { desde: string; hasta: string } {
  const desde = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return { desde, hasta: `${anio}-${String(mes).padStart(2, "0")}-${String(ultimo).padStart(2, "0")}` };
}

function horasExtraVistaDe(
  fila: FilaHorasPeriodo, jornadas: readonly JornadaFecha[] | null,
  feriados: readonly string[], recargos: readonly { tipo: TipoRecargo; milesimas: number }[],
): HorasExtraVista {
  const configuracionSql = fila.horasExtraConfiguracion ?? null;
  const vacia = (
    estado: HorasExtraVista["estado"], motivo: HorasExtraVista["motivo"],
  ): HorasExtraVista => ({
    estado, motivo,
    criterio: configuracionSql?.alcance ?? null,
    umbralMinutos: configuracionSql?.umbralMinutos ?? null,
    minutosEfectivos: 0, minutosExtra: 0, horasExtra: 0,
    valorHoraBaseCentavos: null, detallePorRecargo: [], detallePorFecha: [],
    importeExtraCentavos: 0, importeBrutoCentavos: 0,
  });
  if (!configuracionSql || !fila.modalidad) return vacia("SIN_CONFIGURACION", null);
  const precioCentavos = fila.modalidad === "HORARIA"
    ? fila.precioHoraCentavos
    : (fila.precioMensualCentavos ?? fila.precioHoraCentavos);
  const configuracion = configuracionHorasExtraParaCalculo({
    configuracion: configuracionSql,
    modalidadCategoria: configuracionSql.modalidadCategoria ?? fila.modalidad,
    precioCentavos,
  });
  if (!configuracion) return vacia("SIN_DETALLE", "SIN_PRECIO");
  const calculo = calcularHorasExtraEmpleado({
    configuracion, modalidad: fila.modalidad, tieneHorario: jornadas !== null,
    jornadas: jornadas ?? [], faltas: fila.faltas, vacaciones: fila.vacaciones,
    adicionales: fila.adicionales, feriados, recargos,
    // La carga confirmada/corregida no puede quedar por debajo del trabajo
    // efectivo del detalle en modalidad horaria (ver HorasExtraLiquidacion).
    cargaConfirmadaMinutos: fila.modalidad === "HORARIA" && fila.carga
      ? Math.round(fila.carga.horas * 60)
      : null,
  });
  if (calculo.estado === "SIN_CONFIGURACION") return vacia("SIN_CONFIGURACION", null);
  if (calculo.estado === "SIN_DETALLE") return vacia("SIN_DETALLE", calculo.motivo);
  const { resultado } = calculo;
  return {
    estado: "OK", motivo: null,
    criterio: resultado.criterio, umbralMinutos: resultado.umbralMinutos,
    minutosEfectivos: resultado.minutosEfectivos,
    minutosExtra: resultado.minutosExtra, horasExtra: resultado.horasExtra,
    valorHoraBaseCentavos: resultado.valorHoraBaseCentavos,
    detallePorRecargo: resultado.detallePorRecargo.map((detalle) => ({
      ...detalle,
      importeBrutoCentavos: calculo.detalleBrutoPorRecargo
        .find((porTipo) => porTipo.tipo === detalle.tipo)?.importeBrutoCentavos ?? detalle.importeCentavos,
    })),
    detallePorFecha: resultado.detallePorFecha,
    importeExtraCentavos: resultado.importeExtraCentavos,
    importeBrutoCentavos: calculo.importeBrutoCentavos,
  };
}

function propuestaDeFila(
  fila: FilaHorasPeriodo, horarios: readonly VigenciaHorario[],
  recargos: readonly { tipo: TipoRecargo; milesimas: number }[], rango: { desde: string; hasta: string },
): { vista: PropuestaVista; dominio: PropuestaHorasEmpleado; horasExtra: HorasExtraVista }
  | { vista: null; dominio: null; horasExtra: HorasExtraVista } {
  if (horarios.length === 0) {
    return { vista: null, dominio: null, horasExtra: horasExtraVistaDe(fila, null, [], recargos) };
  }
  const jornadas = calcularJornadasProgramadas({
    horarios,
    fechaIngreso: fila.fechaIngreso,
    fechaEgreso: fila.fechaEgreso,
    desde: rango.desde,
    hasta: rango.hasta,
  });
  const feriados = horarios.flatMap((horario) =>
    horario.excepciones
      .filter((excepcion) => excepcion.sinJornada
        && excepcion.fecha >= rango.desde && excepcion.fecha <= rango.hasta)
      .map((excepcion) => excepcion.fecha));
  const propuesta = calcularPropuestaHoras({
    jornadas,
    faltas: fila.faltas,
    adicionales: fila.adicionales,
    vacaciones: fila.vacaciones,
    feriados,
    recargos,
  });
  const conPrecio = fila.modalidad === "HORARIA" && fila.precioHoraCentavos !== null;
  const recargoHoras = propuesta.recargoHoras.map((recargo) => ({
    ...recargo,
    milesimas: recargos.find((r) => r.tipo === recargo.tipo)?.milesimas ?? 0,
    importeCentavos: conPrecio
      ? Math.round(recargo.horas * fila.precioHoraCentavos!
        * (recargos.find((r) => r.tipo === recargo.tipo)?.milesimas ?? 0) / 100000)
      : null,
  }));
  const importeAdicionalesCentavos = conPrecio
    ? recargoHoras.reduce((total, recargo) => total + (recargo.importeCentavos ?? 0), 0)
    : null;
  return {
    dominio: propuesta,
    horasExtra: horasExtraVistaDe(fila, jornadas, feriados, recargos),
    vista: {
      horasPagables: propuesta.horasPagables,
      horasAdicionales: propuesta.horasAdicionales,
      horasPropuestas: propuesta.horasPropuestas,
      recargoHoras,
      esEstimacion: true,
      importeAdicionalesCentavos,
    },
  };
}

function estadoDe(fila: FilaHorasPeriodo, propuesta: PropuestaVista | null): EstadoHorasEmpleado {
  return !propuesta ? "SIN_HORARIO_MANUAL"
    : fila.carga === null ? "PENDIENTE"
      : fila.carga.motivo !== null ? "CORREGIDA" : "CONFIRMADA";
}

export function crearConsultarResumenHoras(lector: LectorHorasTrabajadas) {
  return async (actor: ContextoUsuario, anio: number, mes: number): Promise<readonly ResumenHorasEmpleado[]> => {
    exigirPermiso(actor, "horas:cargar");
    const filas = await lector.datosPeriodo(actor, anio, mes);
    const rango = rangoDeMes(anio, mes);
    return Promise.all(filas.map(async (fila) => {
      const [recargos, horarios] = await Promise.all([
        lector.recargosVigentes(actor, fila.empresaId),
        lector.horariosDeEmpleado(actor, empleadoIdDe(fila.empleadoId)),
      ]);
      const calculada = propuestaDeFila(fila, horarios, recargos, rango);
      const propuesta = calculada.vista;
      return {
        empleadoId: fila.empleadoId,
        legajo: fila.legajo,
        nombreCompleto: fila.nombreCompleto,
        categoria: fila.categoria,
        modalidad: fila.modalidad,
        propuesta,
        guardado: fila.carga ? {
          horas: fila.carga.horas, origen: fila.carga.origen,
          motivo: fila.carga.motivo, corregidoEn: fila.carga.corregidoEn,
        } : null,
        estado: estadoDe(fila, propuesta),
        desfasado: fila.carga !== null && propuesta !== null
          && fila.carga.horas !== propuesta.horasPropuestas,
        pagadaCongelada: fila.pagada,
        importeAdicionalesCentavos: propuesta?.importeAdicionalesCentavos ?? null,
        horasExtra: calculada.horasExtra,
      };
    }));
  };
}

export interface DetalleHorasEmpleado extends ResumenHorasEmpleado {
  readonly fechas: readonly {
    readonly fecha: string;
    readonly programados: number;
    readonly pagables: number;
    readonly motivoNoPagable: string | null;
    readonly enVacaciones: boolean;
    readonly esFeriado: boolean;
    readonly adicionales: number;
    readonly propuesta: number;
    /** TK-67: minutos por encima del umbral trabajados en la fecha. */
    readonly minutosExtra: number;
  }[];
}

export function crearConsultarDetalleHoras(lector: LectorHorasTrabajadas) {
  return async (
    actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number,
  ): Promise<DetalleHorasEmpleado | null> => {
    exigirPermiso(actor, "horas:cargar");
    const filas = await lector.datosPeriodo(actor, anio, mes);
    const fila = filas.find((candidata) => candidata.empleadoId === empleadoId);
    if (!fila) return null;
    const [recargos, horarios] = await Promise.all([
      lector.recargosVigentes(actor, fila.empresaId),
      lector.horariosDeEmpleado(actor, empleadoIdDe(fila.empleadoId)),
    ]);
    const rango = rangoDeMes(anio, mes);
    const calculada = propuestaDeFila(fila, horarios, recargos, rango);
    const propuesta = calculada.vista;
    const extraPorFecha = new Map(calculada.horasExtra.detallePorFecha.map((dia) => [dia.fecha, dia.minutosExtra]));
    return {
      empleadoId: fila.empleadoId,
      legajo: fila.legajo,
      nombreCompleto: fila.nombreCompleto,
      categoria: fila.categoria,
      modalidad: fila.modalidad,
      propuesta,
      guardado: fila.carga ? {
        horas: fila.carga.horas, origen: fila.carga.origen,
        motivo: fila.carga.motivo, corregidoEn: fila.carga.corregidoEn,
      } : null,
      estado: estadoDe(fila, propuesta),
      desfasado: fila.carga !== null && propuesta !== null
        && fila.carga.horas !== propuesta.horasPropuestas,
      pagadaCongelada: fila.pagada,
      importeAdicionalesCentavos: propuesta?.importeAdicionalesCentavos ?? null,
      horasExtra: calculada.horasExtra,
      fechas: (calculada.dominio?.fechas ?? []).map((deFecha) => ({
        fecha: deFecha.fecha,
        programados: deFecha.programados,
        pagables: deFecha.pagables,
        motivoNoPagable: deFecha.motivoNoPagable,
        enVacaciones: deFecha.enVacaciones,
        esFeriado: deFecha.esFeriado,
        adicionales: deFecha.adicionales,
        propuesta: deFecha.propuesta,
        minutosExtra: extraPorFecha.get(deFecha.fecha) ?? 0,
      })),
    };
  };
}

export interface RegistroHorasTrabajadas {
  guardar(actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number, horas: number, motivo: string): Promise<void>;
}

/**
 * RN-LIQ-30: confirmar o corregir siempre deja motivo y auditoría; RN-LIQ-32:
 * el período pagado lo bloquea la persistencia.
 */
export function crearGuardarHoras(registro: RegistroHorasTrabajadas) {
  return async (
    actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number, horas: number, motivo: string,
  ): Promise<void> => {
    exigirPermiso(actor, "horas:cargar");
    const motivoLimpio = motivo.trim();
    if (motivoLimpio === "") throw new DomainError("LIQ-MOTIVO-REQUERIDO");
    const horasValidas = validarHorasTrabajadas(horas);
    await registro.guardar(actor, empleadoId, anio, mes, horasValidas, motivoLimpio);
  };
}
