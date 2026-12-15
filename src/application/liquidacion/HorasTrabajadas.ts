import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import { validarHorasTrabajadas } from "@/domain/liquidacion/HorasTrabajadas";
import {
  calcularPropuestaHoras, type DiaCalendarioParaPropuesta, type PropuestaHorasEmpleado, type TipoRecargo,
} from "@/domain/liquidacion/PropuestaHoras";
import { calcularJornadasProgramadas, type JornadaFecha } from "@/domain/personal/JornadasProgramadas";
import type { VigenciaHorario } from "@/domain/personal/Horario";
import {
  calcularHorasExtraEmpleado,
  configuracionHorasExtraParaCalculo,
  construirTrabajoEfectivo,
  type ConfiguracionCategoriaHorasExtra,
} from "./HorasExtraLiquidacion";
import {
  LIMITE_JORNADA_INTEGRAMENTE_NOCTURNA_MINUTOS,
  calcularJornadaNocturna,
  type JornadaNocturnaClasificada,
  type JornadaParaNocturnidad,
  type TipoJornadaNocturna,
} from "@/domain/liquidacion/JornadaNocturna";
import { FRANJA_NOCTURNA_LEGAL } from "@/domain/liquidacion/FranjaNocturnaCategoria";
import type { DiaCalendarioVista } from "./CalendarioFeriados";
import {
  estadoConfirmacionDe, esFeriadoNacionalEn, type TramoEfectivo,
} from "@/domain/liquidacion/CalendarioFeriados";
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
 *
 * TK-103 (ronda 2) · RN-LIQ-27: una fecha del calendario de la empresa no es
 * pagable por la jornada normal en esta propuesta (solo cuentan los tramos
 * confirmados de UC-76, o 0), para no pagar dos veces junto al rubro de días
 * especiales; sin acceso a las confirmaciones queda en 0 con su motivo.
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

/** TK-68 · RN-LIQ-49: franja configurada de una categoría vigente en una fecha. */
export interface FranjaNocturnaVigenteEnFecha {
  readonly fecha: string;
  readonly desdeMinutos: number;
  readonly hastaMinutos: number;
}

/**
 * TK-68 · RN-LIQ-50: una serie clasificada (programada o efectiva). Solo
 * clasifica y mide minutos: sin importes, sin política de pago aplicada y
 * sin asumir el régimen rotativo (`limiteIntegraAplica` siempre refleja el
 * límite general, porque a este cálculo nunca se le pide la salvedad).
 * La equivalencia mixta viaja como métrica informativa del art. 200.
 */
export interface SerieJornadaNocturna {
  readonly minutosTotales: number;
  readonly minutosNocturnos: number;
  readonly minutosDiurnos: number;
  readonly horasNocturnas: number;
  readonly minutosMixtaEquivalentes: number;
  readonly cantidadJornadas: number;
  readonly cantidadDiurnas: number;
  readonly cantidadMixtas: number;
  readonly cantidadIntegramenteNocturnas: number;
  readonly cantidadQueExcedenLimiteIntegra: number;
  readonly limiteIntegraMinutos: number;
  readonly limiteIntegraAplica: boolean;
  /** Minutos adicionales sin tramo horario: registrados pero no clasificables. */
  readonly minutosAdicionalesSinTramo: number;
  readonly jornadas: readonly JornadaNocturnaClasificada[];
  readonly detallePorFecha: readonly {
    readonly fecha: string;
    readonly minutosTotales: number;
    readonly minutosNocturnos: number;
    readonly minutosDiurnos: number;
  }[];
}

export interface FranjaNocturnaAplicada {
  readonly desdeMinutos: number;
  readonly hastaMinutos: number;
  readonly origen: "LEGAL" | "CATEGORIA";
  readonly primeraFecha: string;
  readonly ultimaFecha: string;
}

/**
 * TK-68 · RN-LIQ-49/50: clasificación nocturna del detalle. `programada`
 * estima desde el horario completo; `efectiva` parte del trabajo efectivo
 * del detalle (jornada sin faltas ni vacaciones, más los adicionales con
 * tramo). Ambas siguen siendo estimación: se derivan del horario y de los
 * datos registrados, sin fichadas que acrediten asistencia real.
 */
/**
 * TK-68 · RN-LIQ-47/48: un feriado nacional del calendario de la empresa y
 * cómo quedó su confirmación para esta vista. `SIN_ACCESO` es el actor sin
 * `feriados:administrar`: no se leyó ninguna confirmación y la jornada
 * programada de ese día no se cuenta como efectiva.
 */
export interface FeriadoNacionalNocturno {
  readonly fecha: string;
  readonly nombre: string;
  readonly confirmacion: "CONFIRMADA_CON_TRABAJO" | "CONFIRMADA_SIN_TRABAJO" | "SIN_CONFIRMAR" | "SIN_ACCESO";
}

export interface JornadaNocturnaVista {
  readonly estado: "OK" | "SIN_HORARIO" | "SIN_DETALLE";
  readonly esEstimacion: boolean;
  readonly programada: SerieJornadaNocturna | null;
  readonly efectiva: SerieJornadaNocturna | null;
  readonly franjasAplicadas: readonly FranjaNocturnaAplicada[];
  /** TK-68 · RN-LIQ-47/48: feriados nacionales del período y su confirmación visible. */
  readonly feriadosNacionales: readonly FeriadoNacionalNocturno[];
}

export interface LectorHorasTrabajadas {
  datosPeriodo(actor: ContextoUsuario, anio: number, mes: number): Promise<readonly FilaHorasPeriodo[]>;
  horariosDeEmpleado(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<readonly VigenciaHorario[]>;
  recargosVigentes(actor: ContextoUsuario, empresaId: number): Promise<readonly { tipo: TipoRecargo; milesimas: number }[]>;
  /**
   * TK-68 · RN-LIQ-49: la franja configurada de la categoría vigente en cada
   * fecha pedida (contrato SQL `franja_nocturna_categoria_vigente`); las
   * fechas sin fila quedan fuera de la lista y rige la legal. Opcional para
   * lectores sin este detalle. Solo se llama con el permiso ya exigido y con
   * el legajo ya dentro del alcance (la fila de `datosPeriodo` lo acota).
   */
  franjasNocturnasVigentes?: (
    actor: ContextoUsuario, categoriaId: number, fechas: readonly string[],
  ) => Promise<readonly FranjaNocturnaVigenteEnFecha[]>;
  /**
   * TK-68 · RN-LIQ-47: calendario de la empresa activa en el rango (contrato
   * SQL `calendario_empresa_en_rango`, alcance empresa). Opcional para
   * lectores sin este detalle; solo se llama en el detalle, con la fila ya
   * dentro del alcance. No altera la propuesta ni las horas extra.
   */
  calendarioEmpresa?: (
    actor: ContextoUsuario, desde: string, hasta: string,
  ) => Promise<readonly DiaCalendarioVista[]>;
  /**
   * TK-68 · RN-LIQ-48: tramos confirmados de un empleado en un feriado
   * nacional; `null` es «sin confirmar» y `[]` es «confirmado sin trabajo».
   * Opcional y solo invocable con `feriados:administrar`: la función SQL
   * devuelve `null` sin ese permiso y sería indistinguible de un pendiente.
   */
  confirmacionFeriado?: (
    actor: ContextoUsuario, empleadoId: EmpleadoId, calendarioId: number,
  ) => Promise<readonly TramoEfectivo[] | null>;
}

function rangoDeMes(anio: number, mes: number): { desde: string; hasta: string } {
  const desde = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return { desde, hasta: `${anio}-${String(mes).padStart(2, "0")}-${String(ultimo).padStart(2, "0")}` };
}

/**
 * TK-103 (ronda 2) · UC-29 · RN-LIQ-27: días del calendario de la empresa en el
 * rango, con su confirmación visible. Las confirmaciones solo se leen con
 * `feriados:administrar` (sin ese permiso la SQL devuelve `null` y fingiría un
 * pendiente): sin acceso quedan `NO_VISIBLE` y la propuesta no simula trabajo
 * con el horario. Sin lector de calendario devuelve vacío (comportamiento
 * anterior a TK-68/TK-103 para lectores sin ese detalle).
 */
async function diasCalendarioParaPropuesta(
  lector: LectorHorasTrabajadas,
  actor: ContextoUsuario,
  fila: FilaHorasPeriodo,
  rango: { desde: string; hasta: string },
): Promise<readonly DiaCalendarioParaPropuesta[]> {
  if (!lector.calendarioEmpresa) return [];
  const calendario = (await lector.calendarioEmpresa(actor, rango.desde, rango.hasta))
    .filter((dia) => dia.fecha >= rango.desde && dia.fecha <= rango.hasta);
  const puedeLeer = actor.permisos.has("feriados:administrar") && !!lector.confirmacionFeriado;
  const dias: DiaCalendarioParaPropuesta[] = [];
  for (const dia of calendario) {
    if (!puedeLeer) {
      dias.push({
        fecha: dia.fecha, tipo: dia.tipo, pagaSiNoTrabaja: dia.pagaSiNoTrabaja,
        estadoConfirmacion: "NO_VISIBLE",
      });
      continue;
    }
    const tramos = await lector.confirmacionFeriado!(actor, empleadoIdDe(fila.empleadoId), dia.id);
    dias.push({
      fecha: dia.fecha, tipo: dia.tipo, pagaSiNoTrabaja: dia.pagaSiNoTrabaja,
      estadoConfirmacion: estadoConfirmacionDe(tramos),
      tramosConfirmados: tramos ?? undefined,
    });
  }
  return dias;
}

function horasExtraVistaDe(
  fila: FilaHorasPeriodo, jornadas: readonly JornadaFecha[] | null,
  feriados: readonly string[], recargos: readonly { tipo: TipoRecargo; milesimas: number }[],
  fechasConfirmadasConTrabajo: readonly string[] = [],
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
    // TK-103 · RN-LIQ-54: la vista coincide con la generación: los minutos
    // confirmados de un día especial no cobran recargo de horas extra.
    fechasConfirmadasConTrabajo,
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
  diasCalendario: readonly DiaCalendarioParaPropuesta[] = [],
): { vista: PropuestaVista; dominio: PropuestaHorasEmpleado; horasExtra: HorasExtraVista; jornadas: readonly JornadaFecha[] }
  | { vista: null; dominio: null; horasExtra: HorasExtraVista; jornadas: null } {
  if (horarios.length === 0) {
    return { vista: null, dominio: null, horasExtra: horasExtraVistaDe(fila, null, [], recargos), jornadas: null };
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
    diasCalendario,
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
    jornadas,
    horasExtra: horasExtraVistaDe(fila, jornadas, feriados, recargos,
      diasCalendario
        .filter((dia) => dia.estadoConfirmacion === "CONFIRMADA_CON_TRABAJO")
        .map((dia) => dia.fecha)),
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

interface FranjaResuelta {
  readonly desdeMinutos: number;
  readonly hastaMinutos: number;
  readonly origen: "LEGAL" | "CATEGORIA";
}

const MS_POR_DIA_NOCTURNO = 86_400_000;
const MINUTOS_DIA_NOCTURNO = 1440;

/**
 * TK-68: el dominio clasifica con una sola franja por llamada, así que el
 * detalle agrupa las jornadas por la franja vigente en su fecha (RN-LIQ-49)
 * y suma los grupos. El solape entre jornadas de grupos distintos (un cruce
 * de medianoche contra la jornada siguiente) se controla antes de agrupar,
 * para que ningún minuto se cuente dos veces.
 */
function haySolapeEntreJornadas(jornadas: readonly JornadaParaNocturnidad[]): boolean {
  const piezas: { inicio: number; fin: number }[] = [];
  for (const jornada of jornadas) {
    const [anio = 0, mes = 1, dia = 1] = jornada.fecha.split("-").map(Number);
    const inicioDia = Math.floor(Date.UTC(anio, mes - 1, dia) / MS_POR_DIA_NOCTURNO) * MINUTOS_DIA_NOCTURNO;
    for (const tramo of jornada.tramos) {
      const duracion = tramo.hasta > tramo.desde
        ? tramo.hasta - tramo.desde
        : tramo.hasta + MINUTOS_DIA_NOCTURNO - tramo.desde;
      piezas.push({ inicio: inicioDia + tramo.desde, fin: inicioDia + tramo.desde + duracion });
    }
  }
  piezas.sort((a, b) => a.inicio - b.inicio || a.fin - b.fin);
  return piezas.some((pieza, indice) => indice > 0 && piezas[indice - 1]!.fin > pieza.inicio);
}

function clasificarSerieNocturna(
  jornadas: readonly JornadaParaNocturnidad[],
  franjaPorFecha: ReadonlyMap<string, FranjaResuelta>,
  minutosAdicionalesSinTramo: number,
): { serie: SerieJornadaNocturna; franjasAplicadas: FranjaNocturnaAplicada[] } {
  if (haySolapeEntreJornadas(jornadas)) {
    throw new DomainError("LIQ-JORNADA-NOCTURNA-SOLAPADA");
  }
  const grupos = new Map<string, { franja: FranjaResuelta; jornadas: JornadaParaNocturnidad[] }>();
  for (const jornada of jornadas) {
    const franja = franjaPorFecha.get(jornada.fecha)
      ?? { ...FRANJA_NOCTURNA_LEGAL, origen: "LEGAL" as const };
    const clave = `${franja.origen}:${franja.desdeMinutos}:${franja.hastaMinutos}`;
    const grupo = grupos.get(clave) ?? { franja, jornadas: [] };
    grupo.jornadas.push(jornada);
    grupos.set(clave, grupo);
  }

  const detalle = new Map<string, { totales: number; nocturnos: number; diurnos: number }>();
  const todas: JornadaNocturnaClasificada[] = [];
  const franjasAplicadas: FranjaNocturnaAplicada[] = [];
  const suma = {
    minutosTotales: 0, minutosNocturnos: 0, minutosDiurnos: 0, horasNocturnas: 0,
    minutosMixtaEquivalentes: 0, cantidadDiurnas: 0, cantidadMixtas: 0,
    cantidadIntegramenteNocturnas: 0, cantidadQueExcedenLimiteIntegra: 0,
    limiteIntegraMinutos: LIMITE_JORNADA_INTEGRAMENTE_NOCTURNA_MINUTOS, limiteIntegraAplica: true,
  };
  for (const { franja, jornadas: delGrupo } of grupos.values()) {
    // Sin `esEquipoRotativo`: no se asume ningún régimen; rige el límite general.
    const resultado = calcularJornadaNocturna({
      configuracion: { desdeMinutos: franja.desdeMinutos, hastaMinutos: franja.hastaMinutos },
      jornadas: delGrupo,
    });
    todas.push(...resultado.jornadas);
    suma.minutosTotales += resultado.minutosTotales;
    suma.minutosNocturnos += resultado.minutosNocturnos;
    suma.minutosDiurnos += resultado.minutosDiurnos;
    suma.minutosMixtaEquivalentes += resultado.minutosMixtaEquivalentes;
    suma.cantidadDiurnas += resultado.cantidadDiurnas;
    suma.cantidadMixtas += resultado.cantidadMixtas;
    suma.cantidadIntegramenteNocturnas += resultado.cantidadIntegramenteNocturnas;
    suma.cantidadQueExcedenLimiteIntegra += resultado.cantidadQueExcedenLimiteIntegra;
    suma.limiteIntegraMinutos = resultado.limiteIntegraMinutos;
    // Sin pedir la salvedad, todo grupo clasifica con el límite general vigente.
    for (const porFecha of resultado.detallePorFecha) {
      const acumulado = detalle.get(porFecha.fecha) ?? { totales: 0, nocturnos: 0, diurnos: 0 };
      acumulado.totales += porFecha.minutosTotales;
      acumulado.nocturnos += porFecha.minutosNocturnos;
      acumulado.diurnos += porFecha.minutosDiurnos;
      detalle.set(porFecha.fecha, acumulado);
    }
    const fechas = delGrupo.map((jornada) => jornada.fecha).sort();
    franjasAplicadas.push({
      desdeMinutos: franja.desdeMinutos, hastaMinutos: franja.hastaMinutos, origen: franja.origen,
      primeraFecha: fechas[0]!, ultimaFecha: fechas.at(-1)!,
    });
  }
  todas.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  return {
    serie: {
      ...suma,
      horasNocturnas: suma.minutosNocturnos / 60,
      cantidadJornadas: todas.length,
      minutosAdicionalesSinTramo,
      jornadas: todas,
      detallePorFecha: [...detalle.entries()]
        .sort(([fechaA], [fechaB]) => (fechaA < fechaB ? -1 : 1))
        .map(([fecha, acumulado]) => ({
          fecha, minutosTotales: acumulado.totales,
          minutosNocturnos: acumulado.nocturnos, minutosDiurnos: acumulado.diurnos,
        })),
    },
    franjasAplicadas,
  };
}

function serieNocturnaSegura(
  jornadas: readonly JornadaParaNocturnidad[],
  franjaPorFecha: ReadonlyMap<string, FranjaResuelta>,
  minutosAdicionalesSinTramo: number,
): { serie: SerieJornadaNocturna | null; franjasAplicadas: FranjaNocturnaAplicada[]; invalida: boolean } {
  try {
    const { serie, franjasAplicadas } = clasificarSerieNocturna(jornadas, franjaPorFecha, minutosAdicionalesSinTramo);
    return { serie, franjasAplicadas, invalida: false };
  } catch (error) {
    if (error instanceof DomainError && error.codigo.startsWith("LIQ-JORNADA-NOCTURNA")) {
      return { serie: null, franjasAplicadas: [], invalida: true };
    }
    throw error;
  }
}

function fechaSiguiente(fecha: string): string {
  const [anio = 0, mes = 1, dia = 1] = fecha.split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia) + MS_POR_DIA_NOCTURNO).toISOString().slice(0, 10);
}

/**
 * TK-68 · RN-LIQ-47/48: feriados nacionales del período según el calendario
 * de la empresa, con la confirmación visible para el actor. Las
 * confirmaciones solo se leen con `feriados:administrar` (sin ese permiso la
 * SQL devuelve `null` y fingiría un pendiente); sin acceso, cada feriado
 * queda `SIN_ACCESO`. Confirmado sin trabajo (`[]`) y pendiente (`null`)
 * comparten el efecto (cero tramos) pero no el rótulo.
 */
async function feriadosNacionalesDe(
  lector: LectorHorasTrabajadas,
  actor: ContextoUsuario,
  fila: FilaHorasPeriodo,
  rango: { desde: string; hasta: string },
): Promise<{
  feriados: readonly FeriadoNacionalNocturno[];
  porFecha: ReadonlyMap<string, DiaCalendarioVista>;
  confirmacionPorFecha: ReadonlyMap<string, readonly TramoEfectivo[] | null>;
}> {
  // Se lee un día más allá del período: el cruce de medianoche del último
  // día puede caer en un feriado del día siguiente y debe truncarse igual.
  const calendario = lector.calendarioEmpresa
    ? await lector.calendarioEmpresa(actor, rango.desde, fechaSiguiente(rango.hasta))
    : [];
  const nacionales = calendario
    .filter((dia) => esFeriadoNacionalEn(calendario, dia.fecha))
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const enPeriodo = nacionales.filter((dia) => dia.fecha <= rango.hasta);
  const puedeLeer = actor.permisos.has("feriados:administrar") && !!lector.confirmacionFeriado;
  const confirmacionPorFecha = new Map<string, readonly TramoEfectivo[] | null>();
  const feriados: FeriadoNacionalNocturno[] = [];
  for (const dia of enPeriodo) {
    if (puedeLeer) {
      confirmacionPorFecha.set(
        dia.fecha,
        await lector.confirmacionFeriado!(actor, empleadoIdDe(fila.empleadoId), dia.id),
      );
    }
    feriados.push({
      fecha: dia.fecha,
      nombre: dia.nombre,
      confirmacion: !puedeLeer
        ? "SIN_ACCESO"
        : estadoConfirmacionDe(confirmacionPorFecha.get(dia.fecha) ?? null),
    });
  }
  return {
    feriados,
    porFecha: new Map(nacionales.map((dia) => [dia.fecha, dia])),
    confirmacionPorFecha,
  };
}

/**
 * TK-68 · Armado de la vista nocturna del detalle. La franja se pide una sola
 * vez, por las fechas de inicio de jornada de ambas series, y solo cuando hay
 * categoría y lector que la resuelva: sin configuración vigente en una fecha
 * rige la legal (RN-LIQ-49). `programada` sale de las jornadas del horario;
 * `efectiva`, del trabajo efectivo del detalle (misma construcción que las
 * horas extra: sin faltas ni vacaciones, con los adicionales con tramo),
 * salvo en feriados nacionales: ahí manda el calendario y la confirmación
 * (RN-LIQ-47/48) —solo los tramos confirmados con `feriados:administrar`
 * acreditan trabajo ese día: reemplazan lo programado y también dejan fuera
 * cualquier adicional con tramo de esa fecha; pendiente, confirmado sin
 * trabajo o sin acceso lo excluyen en vez de simular trabajo por horario—.
 * Un tramo que cruza hacia un feriado nacional se trunca a medianoche: el
 * día del feriado lo gobierna su confirmación, no la jornada anterior
 * (incluye el arrastre entre feriados consecutivos, sin duplicar el tramo
 * propio confirmado del día siguiente). La propuesta de horas y las horas
 * extra no se ven afectadas por esta vista.
 */
async function jornadaNocturnaVistaDe(
  lector: LectorHorasTrabajadas,
  actor: ContextoUsuario,
  fila: FilaHorasPeriodo,
  jornadasProgramadas: readonly JornadaFecha[] | null,
  rango: { desde: string; hasta: string },
): Promise<JornadaNocturnaVista> {
  const programadas: JornadaParaNocturnidad[] = (jornadasProgramadas ?? [])
    .filter((jornada) => jornada.tramos.length > 0)
    .map((jornada) => ({ fecha: jornada.fecha, tramos: jornada.tramos }));
  const { feriados, porFecha: feriadoPorFecha, confirmacionPorFecha } =
    await feriadosNacionalesDe(lector, actor, fila, rango);
  // Trabajo efectivo de la jornada programada, sin los adicionales: en un
  // feriado nacional lo programado se excluye o reemplaza, y el adicional con
  // tramo de esa fecha también queda fuera (no acredita trabajo del feriado,
  // UC-76); solo se conserva el adicional que inicia fuera del feriado.
  const trabajoJornada = construirTrabajoEfectivo({
    jornadas: jornadasProgramadas ?? [],
    faltas: fila.faltas,
    vacaciones: fila.vacaciones,
    adicionales: [],
  });
  const programadosPorFecha = new Map<string, { desde: number; hasta: number }[]>();
  for (const tramo of trabajoJornada.tramos) {
    const lista = programadosPorFecha.get(tramo.fecha) ?? [];
    lista.push({ desde: tramo.desde, hasta: tramo.hasta });
    programadosPorFecha.set(tramo.fecha, lista);
  }
  const adicionalesPorFecha = new Map<string, { desde: number; hasta: number }[]>();
  for (const adicional of fila.adicionales) {
    if (!adicional.tramo) continue;
    const lista = adicionalesPorFecha.get(adicional.fecha) ?? [];
    lista.push({ desde: adicional.tramo.desde, hasta: adicional.tramo.hasta });
    adicionalesPorFecha.set(adicional.fecha, lista);
  }
  const efectivas: JornadaParaNocturnidad[] = [];
  for (const fecha of [...new Set([...programadosPorFecha.keys(), ...adicionalesPorFecha.keys(), ...confirmacionPorFecha.keys()])].sort()) {
    let tramos: { desde: number; hasta: number }[] = [];
    if (feriadoPorFecha.has(fecha)) {
      const confirmados = confirmacionPorFecha.get(fecha);
      if (confirmados && confirmados.length > 0) {
        tramos = [...tramos, ...confirmados.map((t) => ({ desde: t.desde, hasta: t.hasta }))];
      }
    } else {
      tramos = [...tramos, ...(programadosPorFecha.get(fecha) ?? [])];
    }
    // En feriado nacional, ningún adicional acredita trabajo de ese día:
    // solo los tramos confirmados leídos con `feriados:administrar`.
    if (!feriadoPorFecha.has(fecha)) {
      tramos = [...tramos, ...(adicionalesPorFecha.get(fecha) ?? [])];
    }
    if (feriadoPorFecha.has(fechaSiguiente(fecha))) {
      tramos = tramos
        .map((tramo) => (tramo.hasta < tramo.desde
          ? { desde: tramo.desde, hasta: MINUTOS_DIA_NOCTURNO }
          : tramo))
        .filter((tramo) => tramo.hasta > tramo.desde);
    }
    if (tramos.length > 0) efectivas.push({ fecha, tramos });
  }
  const minutosSinTramo = fila.adicionales
    .filter((adicional) => !adicional.tramo)
    .reduce((total, adicional) => total + (adicional.minutos ?? 0), 0);

  const fechas = [...new Set([...programadas, ...efectivas].map((jornada) => jornada.fecha))].sort();
  const franjaPorFecha = new Map<string, FranjaResuelta>();
  if (fechas.length > 0 && fila.categoriaId != null && lector.franjasNocturnasVigentes) {
    const vigentes = await lector.franjasNocturnasVigentes(actor, fila.categoriaId, fechas);
    for (const vigente of vigentes) {
      franjaPorFecha.set(vigente.fecha, {
        desdeMinutos: vigente.desdeMinutos, hastaMinutos: vigente.hastaMinutos, origen: "CATEGORIA",
      });
    }
  }

  const deProgramada = jornadasProgramadas === null
    ? { serie: null, franjasAplicadas: [] as FranjaNocturnaAplicada[], invalida: false }
    : serieNocturnaSegura(programadas, franjaPorFecha, 0);
  const deEfectiva = efectivas.length === 0
    ? { serie: null, franjasAplicadas: [] as FranjaNocturnaAplicada[], invalida: false }
    : serieNocturnaSegura(efectivas, franjaPorFecha, minutosSinTramo);
  const sinHorario = jornadasProgramadas === null && efectivas.length === 0;
  const estado: JornadaNocturnaVista["estado"] = deEfectiva.invalida || deProgramada.invalida
    ? "SIN_DETALLE"
    : sinHorario ? "SIN_HORARIO" : "OK";

  const franjas = new Map<string, FranjaNocturnaAplicada>();
  for (const aplicada of [...deProgramada.franjasAplicadas, ...deEfectiva.franjasAplicadas]) {
    const clave = `${aplicada.origen}:${aplicada.desdeMinutos}:${aplicada.hastaMinutos}`;
    const previa = franjas.get(clave);
    franjas.set(clave, previa ? {
      ...previa,
      primeraFecha: previa.primeraFecha < aplicada.primeraFecha ? previa.primeraFecha : aplicada.primeraFecha,
      ultimaFecha: previa.ultimaFecha > aplicada.ultimaFecha ? previa.ultimaFecha : aplicada.ultimaFecha,
    } : aplicada);
  }

  return {
    estado,
    esEstimacion: true,
    programada: deProgramada.serie,
    efectiva: deEfectiva.serie,
    feriadosNacionales: feriados,
    franjasAplicadas: [...franjas.values()].sort((a, b) => (a.primeraFecha < b.primeraFecha ? -1 : 1)),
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
      // TK-103 (ronda 2): el resumen ya no puede mostrar la jornada de un día
      // del calendario como pagable sin leer el calendario (RN-LIQ-27).
      const diasCalendario = await diasCalendarioParaPropuesta(lector, actor, fila, rango);
      const calculada = propuestaDeFila(fila, horarios, recargos, rango, diasCalendario);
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
  /** TK-68 · RN-LIQ-50: clasificación nocturna estimada del período. */
  readonly jornadaNocturna: JornadaNocturnaVista;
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
    /** TK-68: minutos nocturnos efectivos atribuidos a la fecha calendario. */
    readonly minutosNocturnosEfectivos: number;
    /** TK-68: tipo de la jornada efectiva que inicia en la fecha; nulo si no hay. */
    readonly tipoJornadaNocturnaEfectiva: TipoJornadaNocturna | null;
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
    const diasCalendario = await diasCalendarioParaPropuesta(lector, actor, fila, rango);
    const calculada = propuestaDeFila(fila, horarios, recargos, rango, diasCalendario);
    const propuesta = calculada.vista;
    const extraPorFecha = new Map(calculada.horasExtra.detallePorFecha.map((dia) => [dia.fecha, dia.minutosExtra]));
    // TK-68: la franja se lee recién acá, con la fila ya dentro del alcance.
    const jornadaNocturna = await jornadaNocturnaVistaDe(lector, actor, fila, calculada.jornadas, rango);
    const nocturnosPorFecha = new Map(
      (jornadaNocturna.efectiva?.detallePorFecha ?? []).map((dia) => [dia.fecha, dia.minutosNocturnos]),
    );
    const tipoPorFecha = new Map(
      (jornadaNocturna.efectiva?.jornadas ?? []).map((jornada) => [jornada.fecha, jornada.tipo]),
    );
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
      jornadaNocturna,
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
        minutosNocturnosEfectivos: nocturnosPorFecha.get(deFecha.fecha) ?? 0,
        tipoJornadaNocturnaEfectiva: tipoPorFecha.get(deFecha.fecha) ?? null,
      })),
    };
  };
}

export interface ResultadoCargaHorasMcp {
  readonly id: number;
  readonly empleadoId: EmpleadoId;
  readonly anio: number;
  readonly mes: number;
  readonly horas: number;
  readonly repetida: boolean;
}

export interface RegistroHorasTrabajadas {
  guardar(actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number, horas: number, motivo: string): Promise<void>;
}

export interface RegistroHorasTrabajadasMcp {
  guardarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId,
    anio: number, mes: number, horas: number, motivo: string,
  ): Promise<ResultadoCargaHorasMcp>;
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

/** TK-89 · UC-29 por MCP: misma validación y reclamo atómico en la base. */
export function crearGuardarHorasMcp(registro: Pick<RegistroHorasTrabajadasMcp, "guardarMcp">) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId,
    anio: number, mes: number, horas: number, motivo: string,
  ): Promise<ResultadoCargaHorasMcp> => {
    exigirPermiso(actor, "horas:cargar");
    const motivoLimpio = motivo.trim();
    if (motivoLimpio === "") throw new DomainError("LIQ-MOTIVO-REQUERIDO");
    return registro.guardarMcp(actor, sello, empleadoId, anio, mes, validarHorasTrabajadas(horas), motivoLimpio);
  };
}
