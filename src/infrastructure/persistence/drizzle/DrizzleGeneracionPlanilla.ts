import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { CambioLineaPlanilla } from "@/application/liquidacion/EditarLineaPlanilla";
import type { ExportacionPlanilla, PlanillaVista } from "@/application/liquidacion/PlanillaVista";
import type { TransicionPlanilla } from "@/application/liquidacion/TransicionarPlanilla";
import {
  calcularHorasExtraEmpleado,
  conceptosHorasExtraEtapa,
  configuracionHorasExtraParaCalculo,
  type AdicionalParaHorasExtra,
  type ConfiguracionCategoriaHorasExtra,
} from "@/application/liquidacion/HorasExtraLiquidacion";
import { conceptosPagoDiasEspecialesEtapa } from "@/application/liquidacion/PagoDiasEspeciales";
import {
  calcularPagoDiasEspeciales,
  type DiaEspecialParaPago,
  type PorcentajeDiaEspecialVigente,
} from "@/domain/liquidacion/PagoDiasEspeciales";
import type { FormaPagoLinea } from "@/domain/liquidacion/FormaPagoLinea";
import type { RecargoVigente } from "@/domain/liquidacion/PropuestaHoras";
import { regenerarLineas } from "@/domain/liquidacion/RegenerarLineas";
import { seleccionarFormaPagoLinea } from "@/domain/liquidacion/FormaPagoLinea";
import { esCasoDudosoReparto } from "@/domain/liquidacion/RepartoMixto";
import { resumirGeneracion } from "@/domain/liquidacion/ResumenGeneracion";
import {
  calcularPresentismo, decisionConservada, type PropuestaPresentismo,
} from "@/domain/liquidacion/Presentismo";
import { calcularJornadasProgramadas } from "@/domain/personal/JornadasProgramadas";
import type { VigenciaHorario } from "@/domain/personal/Horario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type EmpleadoId, type IdDe } from "@/domain/shared/Ids";

type DatosEmpleado = Parameters<typeof regenerarLineas>[1][number]["datos"];
interface EmpleadoLiquidable {
  empleadoId: number;
  legajo: string;
  nombre: string;
  cuitCuil: string | null;
  cbu: string | null;
  aliasBancario: string | null;
  unidadId: number | null;
  unidadNombre: string | null;
  categoriaNombre: string | null;
  diasActividad: number;
  diasPeriodo: number;
  datos: Omit<DatosEmpleado, "conceptos"> & {
    conceptos: readonly (DatosEmpleado["conceptos"][number] & {
      conceptoId: number;
      valorId: number;
      nombre: string;
      orden: number;
    })[];
  };
  /** M4.2: configuración vigente de presentismo para la categoría (UC-45). */
  presentismo: {
    forma: string; base: string; tasa: number | null;
    montoCentavos: number | null; vigenteDesde: string;
    efecto?: string; prorrateoPor?: string; criterio?: string;
  } | null;
  presentismoFaltas: readonly {
    fechaDesde: string; fechaHasta: string; estadoJustificacion: string;
  }[];
  /** TK-67: minutos de tardanzas y salidas anticipadas confirmadas (prorrateo por horas). */
  presentismoIncidenciasMinutos?: number;
  presentismoPrevio: {
    estado: string; importeCentavos: number; forma: string; base: string;
    tasa: number | null; montoCentavos: number | null; vigenciaUsada: string;
    efecto?: string; prorrateoPor?: string; criterio?: string;
    faltasInjustificadas: number; faltasJustificadas: number; faltasPendientes?: number;
    diasProgramados: number; diasTrabajados: number; avisado: boolean;
    importeLlenoCentavos?: number;
    importeAplicadoCentavos?: number | null;
    datosInsuficientes?: boolean;
  } | null;
  horarios: readonly VigenciaHorario[];
}

interface DatosGeneracion {
  planillaId: number;
  empleados: EmpleadoLiquidable[];
  anteriores: Parameters<typeof regenerarLineas>[0];
}

/** TK-67: fila de private.datos_horas_extra_generacion (migración 213000). */
interface DatosHorasExtraEmpleado {
  empleadoId: number;
  configuracion: (ConfiguracionCategoriaHorasExtra & {
    modalidadCategoria?: "MENSUAL" | "HORARIA";
  }) | null;
  adicionales: readonly AdicionalParaHorasExtra[];
  vacaciones: readonly { fechaDesde: string; fechaHasta: string }[];
  carga: { horas: number; origen: string } | null;
}

interface DatosHorasExtraGeneracion {
  empleados: DatosHorasExtraEmpleado[];
  recargos: readonly RecargoVigente[];
}

/** TK-103: fila de private.datos_dias_especiales_generacion (migración TK-103). */
interface DatosDiasEspecialesEmpleado {
  empleadoId: number;
  modalidad: "MENSUAL" | "HORARIA" | null;
  precioCentavos: number | null;
  divisorHoras: number | null;
  dias: readonly (Omit<DiaEspecialParaPago, "confirmacion"> & {
    confirmacion: { tramos: readonly { desde: number; hasta: number }[] } | null;
  })[];
}

interface DatosDiasEspecialesGeneracion {
  empleados: DatosDiasEspecialesEmpleado[];
  porcentajes: readonly PorcentajeDiaEspecialVigente[];
}

const dinero = (centavos: number | null | undefined) => centavos == null ? null : (centavos / 100).toFixed(2);

interface FormasPlanilla {
  activas: (FormaPagoLinea & { nombre: string })[];
  lineas: { empleadoId: number; elegida: FormaPagoLinea | null }[];
}

type PropuestaConDecision = PropuestaPresentismo & {
  readonly estado: "PENDIENTE" | "APLICADO" | "DESCARTADO";
  readonly avisado: boolean;
  /** TK-67: importe a pagar si la decisión es aplicar (sugerido o completo). */
  readonly importeAplicadoCentavos: number | null;
};

/** Fechas ISO inclusivas entre dos extremos (para el fallback sin horario). */
function fechasEntre(desde: string, hasta: string): string[] {
  const fechas: string[] = [];
  const fin = Date.parse(`${hasta}T00:00:00Z`);
  for (let dia = Date.parse(`${desde}T00:00:00Z`); dia <= fin; dia += 86_400_000) {
    fechas.push(new Date(dia).toISOString().slice(0, 10));
  }
  return fechas;
}

/**
 * TK-67: jornadas programadas con sus minutos (para el prorrateo por horas).
 * Sin horario no se conocen los minutos: las fechas de actividad van con
 * cero y el dominio vuelve al prorrateo por días.
 */
function jornadasPresentismo(
  empleado: EmpleadoLiquidable,
): readonly { readonly fecha: string; readonly minutos: number }[] {
  const { datos } = empleado;
  if ((empleado.horarios ?? []).length > 0) {
    return calcularJornadasProgramadas({
      horarios: empleado.horarios,
      fechaIngreso: datos.ingreso, fechaEgreso: datos.egreso,
      desde: datos.periodoDesde, hasta: datos.periodoHasta,
    }).filter((jornada) => jornada.minutos > 0)
      .map((jornada) => ({ fecha: jornada.fecha, minutos: jornada.minutos }));
  }
  const desde = datos.ingreso > datos.periodoDesde ? datos.ingreso : datos.periodoDesde;
  const hastaCrudo = datos.egreso !== null && datos.egreso < datos.periodoHasta ? datos.egreso : datos.periodoHasta;
  return fechasEntre(desde, hastaCrudo).map((fecha) => ({ fecha, minutos: 0 }));
}

/**
 * RN-LIQ-40 y TK-67: días afectados separados por estado. Con el criterio
 * anterior, justificadas y pendientes prorratean juntas; con el confirmado,
 * la justificada no reduce y la pendiente genera revisión manual. Una
 * fecha con varias faltas cuenta una sola vez, con precedencia
 * injustificada > pendiente > justificada.
 */
function conteoFaltasPresentismo(
  empleado: EmpleadoLiquidable, programadas: ReadonlySet<string>,
  minutosPorFecha?: ReadonlyMap<string, number>,
): {
  injustificadas: number; justificadas: number; pendientes: number;
  minutosInjustificados: number;
} {
  const injustificadas = new Set<string>();
  const justificadas = new Set<string>();
  const pendientes = new Set<string>();
  for (const falta of empleado.presentismoFaltas ?? []) {
    const estado = falta.estadoJustificacion;
    const destino = estado === "SIN_JUSTIFICAR" || estado === "RECHAZADA"
      ? injustificadas
      : estado === "PENDIENTE_REVISION" ? pendientes
      : estado === "JUSTIFICADA" ? justificadas : null;
    if (!destino) continue;
    for (const fecha of fechasEntre(falta.fechaDesde, falta.fechaHasta)) {
      if (programadas.has(fecha)) destino.add(fecha);
    }
  }
  for (const fecha of injustificadas) { justificadas.delete(fecha); pendientes.delete(fecha); }
  for (const fecha of pendientes) justificadas.delete(fecha);
  let minutosInjustificados = 0;
  for (const fecha of injustificadas) minutosInjustificados += minutosPorFecha?.get(fecha) ?? 0;
  return {
    injustificadas: injustificadas.size,
    justificadas: justificadas.size,
    pendientes: pendientes.size,
    minutosInjustificados,
  };
}

export class DrizzleGeneracionPlanilla {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  consultar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion"> | null = null) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: PlanillaVista[] }>(sql`
        select private.consultar_planillas(${periodo}::bigint) as datos
      `);
      return fila?.datos ?? [];
    });
  }

  prepararPeriodo(actor: ContextoUsuario, anio: number, mes: number) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ id: string }>(sql`
        select private.preparar_periodo_planilla(${anio}::integer, ${mes}::integer) as id
      `);
      return idDe<"PeriodoLiquidacion">(Number(fila?.id));
    });
  }

  formasPago(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: FormasPlanilla | null }>(sql`select private.formas_pago_planilla(${periodo}::bigint) as datos`);
      return fila?.datos?.activas ?? [];
    });
  }

  generar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, cambio?: CambioLineaPlanilla) {
    return this.recalcular(actor, periodo, cambio?.empleadoId ?? null, cambio);
  }

  regenerarPorFalta(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, empleado: EmpleadoId) {
    return this.recalcular(actor, periodo, empleado);
  }

  private async recalcular(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, empleado: EmpleadoId | null, cambio?: CambioLineaPlanilla) {
    try {
      return await this.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
        await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
        const [fila] = await tx.execute<{ datos: DatosGeneracion }>(sql`
          select private.datos_generacion_planilla(${periodo}::bigint, ${empleado}::bigint) as datos
        `);
        if (!fila) throw new Error("No se obtuvieron los datos de la planilla.");

        const { planillaId, empleados } = fila.datos;
        const elegidas = new Map(empleados.map((fila) => [fila.empleadoId, fila.datos.formaPagoElegida]));
        if (cambio) {
          const [formas] = await tx.execute<{ datos: FormasPlanilla }>(sql`
            select private.formas_pago_planilla(${periodo}::bigint) as datos
          `);
          if (!formas?.datos.lineas.some((linea) => linea.empleadoId === cambio.empleadoId) || empleados.length === 0) {
            throw new DomainError("LIQ-LINEA-NO-ENCONTRADA");
          }
          if (cambio.tipo === "FORMA_PAGO") {
            const forma = formas.datos.activas.find((opcion) => opcion.id === cambio.formaPagoId);
            if (!forma) throw new DomainError("LIQ-FORMA-PAGO-INVALIDA");
            elegidas.set(cambio.empleadoId, forma);
          }
        }
        let anteriores = fila.datos.anteriores;
        if (cambio?.tipo === "AJUSTE") {
          const previos = anteriores.find((linea) => linea.empleadoId === cambio.empleadoId)?.ajustes ?? [];
          anteriores = [...anteriores.filter((linea) => linea.empleadoId !== cambio.empleadoId), {
            empleadoId: cambio.empleadoId,
            ajustes: [...previos, { descripcion: cambio.descripcion, importeCentavos: cambio.centavos }],
          }];
        }
        const porEmpleado = new Map(empleados.map((empleado) => [empleado.empleadoId, empleado]));
        const conForma = empleados.map((empleado) => ({
          ...empleado, datos: { ...empleado.datos, formaPagoElegida: elegidas.get(empleado.empleadoId) ?? null },
        }));
        // TK-75 · RN-MIX-02: ninguna línea nueva con parte monotributista sin
        // validación de servicio independiente vigente al inicio del período.
        // Sin planilla:generar manda la barrera de autorización existente.
        if (actor.permisos.has("planilla:generar")) {
          const [per] = await tx.execute<{ fechaDesde: string | null }>(sql`
            select private.fecha_desde_periodo(${periodo}::bigint)::text as "fechaDesde"
          `);
          const [val] = await tx.execute<{ datos: number[] | null }>(sql`
            select private.validaciones_servicio_vigentes(${per?.fechaDesde ?? null}::date) as datos
          `);
          const validados = new Set((val?.datos ?? []).map(Number));
          const dudosos = conForma
            .filter((empleado) => {
              const forma = seleccionarFormaPagoLinea(
                empleado.datos.formaPagoPredeterminada, empleado.datos.formaPagoElegida,
              );
              return esCasoDudosoReparto(forma, validados.has(empleado.empleadoId));
            })
            .map((empleado) => empleado.legajo);
          if (dudosos.length > 0) {
            throw new DomainError("MIX-FORMA-SIN-VALIDACION", { legajos: dudosos.join(", ") });
          }
        }
        // M4.2 · UC-46 (RN-LIQ-39 a 41): primero el cálculo sin presentismo;
        // la propuesta se deriva de ese bruto y de las faltas sobre las
        // jornadas programadas; una decisión previa se conserva salvo que
        // cambien la regla o el importe (vuelve a pendiente con aviso).
        const preliminares = regenerarLineas(anteriores, conForma);
        const preliminarPorEmpleado = new Map(preliminares.map((resultado) => [resultado.empleadoId, resultado]));
        const propuestas = new Map<number, PropuestaConDecision>();
        for (const empleado of conForma) {
          if (!empleado.presentismo) continue;
          const calculoPreliminar = preliminarPorEmpleado.get(empleado.empleadoId)?.linea.calculo ?? null;
          const jornadas = jornadasPresentismo(empleado);
          const programadas = new Set(jornadas.map((jornada) => jornada.fecha));
          const conteo = conteoFaltasPresentismo(
            empleado, programadas,
            new Map(jornadas.map((jornada) => [jornada.fecha, jornada.minutos])),
          );
          const propuesta = calcularPresentismo({
            configuracion: {
              categoriaId: empleado.datos.categorias[0]?.categoriaId ?? 0,
              forma: empleado.presentismo.forma === "FIJO" ? "FIJO" : "PORCENTAJE",
              base: empleado.presentismo.base === "BRUTO_SIN_FALTAS" ? "BRUTO_SIN_FALTAS" : "SALARIO_BASICO",
              tasa: empleado.presentismo.tasa,
              montoCentavos: empleado.presentismo.montoCentavos,
              vigenteDesde: empleado.presentismo.vigenteDesde,
              efecto: empleado.presentismo.efecto === "PRORRATEO" ? "PRORRATEO" : "PERDIDA_TOTAL",
              prorrateoPor: empleado.presentismo.prorrateoPor === "HORAS" ? "HORAS" : "DIAS",
              criterio: empleado.presentismo.criterio === "CONFIRMADO" ? "CONFIRMADO" : "ANTERIOR",
            },
            faltas: {
              injustificadas: conteo.injustificadas,
              justificadas: conteo.justificadas,
              pendientes: conteo.pendientes,
            },
            diasProgramados: programadas.size,
            minutosProgramados: jornadas.reduce((total, jornada) => total + jornada.minutos, 0),
            minutosInjustificados: conteo.minutosInjustificados,
            incidenciasMinutos: empleado.presentismoIncidenciasMinutos ?? 0,
            salarioBasicoCentavos: calculoPreliminar?.remuneracionBrutaBasica ?? 0,
            brutoSinFaltasCentavos: calculoPreliminar?.remuneracionBruta ?? 0,
          });
          const previa = empleado.presentismoPrevio;
          const decision = previa
            ? decisionConservada(previa, propuesta)
            : { estado: "PENDIENTE" as const, avisado: false, importeAplicadoCentavos: null };
          propuestas.set(empleado.empleadoId, { ...propuesta, ...decision });
        }
        const resultados = new Map(preliminares.map((resultado) => [resultado.empleadoId, resultado]));
        const aplicados = conForma.filter((empleado) => {
          const propuesta = propuestas.get(empleado.empleadoId);
          // TK-67: lo aplicado puede ser la reducción o el premio íntegro.
          const aplicado = propuesta?.importeAplicadoCentavos ?? propuesta?.importeCentavos ?? 0;
          return propuesta?.estado === "APLICADO" && aplicado > 0;
        });
        if (aplicados.length > 0) {
          // El aplicado entra al final de la etapa bruto, como bonificación
          // fija: no altera las bases de los demás conceptos ni se duplica
          // al recalcular (el detalle lleva su regla congelada).
          const conPresentismo = aplicados.map((empleado) => {
            const propuesta = propuestas.get(empleado.empleadoId)!;
            return {
              ...empleado,
              datos: {
                ...empleado.datos,
                conceptos: [...empleado.datos.conceptos, {
                  codigo: "__PRESENTISMO__", tipo: "BONIFICACION" as const, tasa: 0,
                  desde: propuesta.vigenciaUsada, hasta: null,
                  etapa: "BRUTO" as const, base: propuesta.base, forma: "FIJO" as const,
                  montoCentavos: propuesta.importeAplicadoCentavos ?? propuesta.importeCentavos,
                  ordenAplicacion: 32767,
                  conceptoId: 0, valorId: 0, nombre: "Presentismo", orden: 32767,
                }],
              },
            };
          });
          for (const resultado of regenerarLineas(anteriores, conPresentismo)) {
            resultados.set(resultado.empleadoId, resultado);
          }
        }
        // TK-67 · RN-LIQ-26: horas extra sobre el trabajo efectivo (jornadas
        // trabajadas + adicionales), con la configuración vigente al primer
        // día y los recargos por fecha/franja. El importe entra al bruto como
        // conceptos fijos de etapa, una fila por tipo de recargo cuya suma es
        // el bruto calculado (sin duplicar las horas que la carga ya pagó en
        // modalidad horaria). Si falta el detalle para clasificar
        // (sin horario, minutos sin tramo en el criterio diario, recargo
        // faltante o carga corregida por debajo del trabajo efectivo), la
        // línea queda bloqueada en vez de pagar de más o de menos en
        // silencio. Sin configuración de categoría no se bloquea:
        // la planilla funciona como antes de este ticket.
        const [filaHorasExtra] = await tx.execute<{ datos: DatosHorasExtraGeneracion }>(sql`
          select private.datos_horas_extra_generacion(${periodo}::bigint) as datos
        `);
        const datosExtraPorEmpleado = new Map(
          (filaHorasExtra?.datos.empleados ?? []).map((dato) => [dato.empleadoId, dato]),
        );
        const recargosExtra = filaHorasExtra?.datos.recargos ?? [];
        // TK-103 · RN-LIQ-51 a 55: días especiales del período (calendario,
        // confirmaciones, divisor y porcentajes). Los tramos confirmados por
        // UC-76 quedan fuera del trabajo efectivo de las horas extra de
        // abajo (RN-LIQ-54: su pago es el adicional de días especiales, no
        // el recargo FERIADO); el resto se liquida en el pase propio de más
        // abajo, con el mismo patrón de conceptos fijos de etapa BRUTO.
        const [filaDiasEspeciales] = await tx.execute<{ datos: DatosDiasEspecialesGeneracion }>(sql`
          select private.datos_dias_especiales_generacion(${periodo}::bigint) as datos
        `);
        const datosDiasPorEmpleado = new Map(
          (filaDiasEspeciales?.datos.empleados ?? []).map((dato) => [dato.empleadoId, dato]),
        );
        const porcentajesDias = filaDiasEspeciales?.datos.porcentajes ?? [];
        const fechasConfirmadasPorEmpleado = new Map<number, string[]>();
        for (const dato of filaDiasEspeciales?.datos.empleados ?? []) {
          const fechas = dato.dias
            .filter((dia) => dia.confirmacion !== null && dia.confirmacion.tramos.length > 0)
            .map((dia) => dia.fecha);
          if (fechas.length > 0) fechasConfirmadasPorEmpleado.set(dato.empleadoId, fechas);
        }
        const conceptosExtraPorEmpleado = new Map<number, ReturnType<typeof conceptosHorasExtraEtapa>>();
        const diasEspecialesPorEmpleado = new Map<number, Map<string, { nombre: string; vigenciaUsada: string }>>();
        const advertenciasDiasPorEmpleado = new Map<number, string[]>();
        const conceptoPresentismoAplicado = (empleadoId: number) => {
          const propuestaPresentismo = propuestas.get(empleadoId);
          const aplicadoPresentismo = propuestaPresentismo?.importeAplicadoCentavos
            ?? propuestaPresentismo?.importeCentavos ?? 0;
          if (propuestaPresentismo?.estado !== "APLICADO" || aplicadoPresentismo <= 0) return null;
          return {
            codigo: "__PRESENTISMO__", tipo: "BONIFICACION" as const, tasa: 0,
            desde: propuestaPresentismo.vigenciaUsada, hasta: null,
            etapa: "BRUTO" as const, base: propuestaPresentismo.base, forma: "FIJO" as const,
            montoCentavos: aplicadoPresentismo, ordenAplicacion: 32767,
            conceptoId: 0, valorId: 0, nombre: "Presentismo", orden: 32767,
          };
        };
        const horasExtraPorEmpleado = new Map<number, Map<string, { nombre: string; vigenciaUsada: string }>>();
        const sinDetalleHorasExtra = new Set<number>();
        const empleadosConExtra = conForma.flatMap((empleado) => {
          const datosExtra = datosExtraPorEmpleado.get(empleado.empleadoId);
          if (!datosExtra?.configuracion) return [];
          const preliminar = preliminarPorEmpleado.get(empleado.empleadoId)?.linea;
          const modalidad = preliminar?.datosCongelados?.modalidad;
          if (!preliminar?.calculo || !modalidad) return [];
          const configuracion = configuracionHorasExtraParaCalculo({
            configuracion: datosExtra.configuracion,
            modalidadCategoria: datosExtra.configuracion.modalidadCategoria === "HORARIA" ? "HORARIA" : "MENSUAL",
            precioCentavos: preliminar.datosCongelados?.importeCentavos ?? null,
          });
          if (!configuracion) {
            sinDetalleHorasExtra.add(empleado.empleadoId);
            return [];
          }
          const jornadas = calcularJornadasProgramadas({
            horarios: empleado.horarios,
            fechaIngreso: empleado.datos.ingreso, fechaEgreso: empleado.datos.egreso,
            desde: empleado.datos.periodoDesde, hasta: empleado.datos.periodoHasta,
          });
          const feriados = empleado.horarios.flatMap((horario) =>
            horario.excepciones
              .filter((excepcion) => excepcion.sinJornada
                && excepcion.fecha >= empleado.datos.periodoDesde
                && excepcion.fecha <= empleado.datos.periodoHasta)
              .map((excepcion) => excepcion.fecha));
          const calculo = calcularHorasExtraEmpleado({
            configuracion, modalidad, tieneHorario: empleado.horarios.length > 0,
            jornadas, faltas: empleado.presentismoFaltas ?? [],
            vacaciones: datosExtra.vacaciones, adicionales: datosExtra.adicionales,
            feriados, recargos: recargosExtra,
            // En horaria, una carga corregida por debajo del trabajo
            // efectivo no convalida el recargo (queda bloqueada).
            cargaConfirmadaMinutos: modalidad === "HORARIA" && datosExtra.carga
              ? Math.round(Number(datosExtra.carga.horas) * 60)
              : null,
            // TK-103 · RN-LIQ-54: los minutos confirmados de un día especial
            // no cobran también el recargo de horas extra.
            fechasConfirmadasConTrabajo: fechasConfirmadasPorEmpleado.get(empleado.empleadoId) ?? [],
          });
          if (calculo.estado === "SIN_DETALLE") {
            sinDetalleHorasExtra.add(empleado.empleadoId);
            return [];
          }
          if (calculo.estado !== "OK" || calculo.importeBrutoCentavos <= 0) return [];
          // Una fila congelada por tipo de recargo; la suma de las filas es
          // el bruto ya calculado (sin doble conteo).
          const vigenciaDesde = datosExtra.configuracion.vigenteDesde;
          const conceptosExtras = conceptosHorasExtraEtapa(calculo, vigenciaDesde);
          conceptosExtraPorEmpleado.set(empleado.empleadoId, conceptosExtras);
          if (conceptosExtras.length === 0) return [];
          horasExtraPorEmpleado.set(empleado.empleadoId, new Map(conceptosExtras.map((concepto) => [
            concepto.codigo,
            { nombre: concepto.nombre, vigenciaUsada: vigenciaDesde },
          ])));
          const conceptos = [...empleado.datos.conceptos];
          // Mismo concepto que el pase de presentismo: esta pasada no debe
          // perderlo al recalcular con el extra.
          const aplicadoPresentismo = conceptoPresentismoAplicado(empleado.empleadoId);
          if (aplicadoPresentismo) conceptos.push(aplicadoPresentismo);
          conceptos.push(...conceptosExtras);
          return [{ ...empleado, datos: { ...empleado.datos, conceptos } }];
        });
        for (const resultado of regenerarLineas(anteriores, empleadosConExtra)) {
          resultados.set(resultado.empleadoId, resultado);
        }
        // TK-103 · RN-LIQ-51 a 55: pago de días especiales al generar o
        // recalcular el borrador. El detalle entra como conceptos fijos de
        // etapa BRUTO, uno por rubro (caso y porcentaje aplicado), con los
        // mismos pases que las horas extra: recalcular no duplica (las
        // líneas se reemplazan enteras en `guardar_generacion_planilla`) y
        // la pagada conserva lo congelado (RN-LIQ-21/25). Sin divisor en una
        // categoría mensual, el adicional trabajado no se calcula y la línea
        // queda con la advertencia FER-PAGO-SIN-DIVISOR (RN-LIQ-52).
        const empleadosConDias = conForma.flatMap((empleado) => {
          const datosDias = datosDiasPorEmpleado.get(empleado.empleadoId);
          if (!datosDias || datosDias.dias.length === 0) return [];
          const preliminar = preliminarPorEmpleado.get(empleado.empleadoId)?.linea;
          const modalidad = preliminar?.datosCongelados?.modalidad ?? datosDias.modalidad;
          if (!preliminar?.calculo || !modalidad) return [];
          const calculo = calcularPagoDiasEspeciales({
            modalidad,
            precioCentavos: preliminar.datosCongelados?.importeCentavos ?? datosDias.precioCentavos,
            divisorHoras: datosDias.divisorHoras,
            fechaIngreso: empleado.datos.ingreso, fechaEgreso: empleado.datos.egreso,
            desde: empleado.datos.periodoDesde, hasta: empleado.datos.periodoHasta,
            horarios: empleado.horarios,
            dias: datosDias.dias.map((dia) => ({
              fecha: dia.fecha, tipo: dia.tipo, pagaSiNoTrabaja: dia.pagaSiNoTrabaja,
              confirmacion: dia.confirmacion ? dia.confirmacion.tramos : null,
            })),
            porcentajes: porcentajesDias,
          });
          if (calculo.advertencias.length > 0) {
            advertenciasDiasPorEmpleado.set(
              empleado.empleadoId,
              [...new Set(calculo.advertencias.map((advertencia) => advertencia.codigo))],
            );
          }
          const conceptosDias = conceptosPagoDiasEspecialesEtapa(calculo);
          if (conceptosDias.length === 0) return [];
          diasEspecialesPorEmpleado.set(empleado.empleadoId, new Map(conceptosDias.map((concepto) => [
            concepto.codigo,
            { nombre: concepto.nombre, vigenciaUsada: concepto.desde },
          ])));
          const conceptos = [...empleado.datos.conceptos];
          const aplicadoPresentismo = conceptoPresentismoAplicado(empleado.empleadoId);
          if (aplicadoPresentismo) conceptos.push(aplicadoPresentismo);
          conceptos.push(...(conceptosExtraPorEmpleado.get(empleado.empleadoId) ?? []));
          conceptos.push(...conceptosDias);
          return [{ ...empleado, datos: { ...empleado.datos, conceptos } }];
        });
        for (const resultado of regenerarLineas(anteriores, empleadosConDias)) {
          resultados.set(resultado.empleadoId, resultado);
        }
        const resultadosFinales = conForma.flatMap((empleado) => {
          const resultado = resultados.get(empleado.empleadoId);
          return resultado ? [resultado] : [];
        });
        const lineas = resultadosFinales.map(({ empleadoId, ajustes, linea }) => {
          const empleado = porEmpleado.get(empleadoId);
          if (!empleado || empleado.unidadId === null) throw new DomainError("EMP-SIN-UNIDAD");
          const { calculo, datosCongelados, alertas, formaPago, seleccion } = linea;
          const tasas = new Map(empleado.datos.conceptos
            .filter((tasa) => tasa.desde <= seleccion.primerDiaTrabajado &&
              (tasa.hasta === null || tasa.hasta >= seleccion.primerDiaTrabajado))
            .map((tasa) => [tasa.codigo, tasa]));
          const detallesCalculados = (calculo?.detalles ?? []).filter((detalle) => detalle.importe > 0)
            .map((detalle) => {
              const tasa = tasas.get(detalle.codigo);
              if (!tasa) throw new Error("No se encontró la vigencia del concepto calculado.");
              return {
                concepto_id: tasa.conceptoId, concepto_valor_id: tasa.valorId, tipo: detalle.tipo,
                descripcion: tasa.nombre, base: dinero(detalle.base), tasa: (detalle.tasa / 1000).toFixed(3),
                importe: dinero(detalle.importe), orden: tasa.orden,
              };
            });
          // M4.1 · RN-LIQ-37: la línea congela etapa, base, forma y vigencia.
          const detallesEtapaCalculados = (calculo?.detallesEtapa ?? []).filter((detalle) => detalle.importe > 0)
            .map((detalle) => {
              if (detalle.codigo.startsWith("__HORAS_EXTRA_")) {
                const extra = horasExtraPorEmpleado.get(empleadoId)?.get(detalle.codigo);
                return {
                  concepto_id: null, concepto_valor_id: null, tipo: detalle.tipo,
                  descripcion: extra?.nombre ?? "Horas extra", base: dinero(detalle.baseImporte), tasa: null,
                  importe: dinero(detalle.importe), orden: detalle.orden,
                  etapa: detalle.etapa, regla_base: detalle.base,
                  forma: detalle.forma, vigencia_usada: extra?.vigenciaUsada ?? empleado.datos.periodoDesde,
                };
              }
              if (detalle.codigo.startsWith("__FERIADO_") || detalle.codigo.startsWith("__NO_LABORABLE_")) {
                // TK-103 · RN-LIQ-55: el detalle congelado del día especial,
                // con su ficha (horas, valor hora, porcentaje e importe).
                const especial = diasEspecialesPorEmpleado.get(empleadoId)?.get(detalle.codigo);
                return {
                  concepto_id: null, concepto_valor_id: null, tipo: detalle.tipo,
                  descripcion: especial?.nombre ?? "Día especial", base: dinero(detalle.baseImporte), tasa: null,
                  importe: dinero(detalle.importe), orden: detalle.orden,
                  etapa: detalle.etapa, regla_base: detalle.base,
                  forma: detalle.forma, vigencia_usada: especial?.vigenciaUsada ?? empleado.datos.periodoDesde,
                };
              }
              if (detalle.codigo === "__PRESENTISMO__") {
                const propuesta = propuestas.get(empleadoId);
                return {
                  concepto_id: null, concepto_valor_id: null, tipo: detalle.tipo,
                  descripcion: "Presentismo", base: dinero(detalle.baseImporte), tasa: null,
                  importe: dinero(detalle.importe), orden: detalle.orden,
                  etapa: detalle.etapa, regla_base: propuesta?.base ?? detalle.base,
                  forma: detalle.forma, vigencia_usada: propuesta!.vigenciaUsada,
                };
              }
              const tasa = tasas.get(detalle.codigo);
              if (!tasa) throw new Error("No se encontró la vigencia del concepto calculado.");
              return {
                concepto_id: tasa.conceptoId, concepto_valor_id: tasa.valorId, tipo: detalle.tipo,
                descripcion: tasa.nombre, base: dinero(detalle.baseImporte),
                tasa: detalle.forma === "PORCENTAJE" ? (detalle.tasa / 1000).toFixed(3) : null,
                importe: dinero(detalle.importe), orden: detalle.orden,
                etapa: detalle.etapa, regla_base: detalle.base, forma: detalle.forma,
                vigencia_usada: tasa.desde,
              };
            });
          const advertenciasDias = advertenciasDiasPorEmpleado.get(empleadoId) ?? [];
          return {
            empleado_id: empleadoId, legajo: empleado.legajo, nombre_completo: empleado.nombre,
            cuit_cuil: empleado.cuitCuil,
            cbu: empleado.cbu, alias_bancario: empleado.aliasBancario,
            unidad_negocio_id: empleado.unidadId, unidad_negocio_nombre: empleado.unidadNombre,
            categoria_id: datosCongelados?.categoriaId, categoria_nombre: empleado.categoriaNombre,
            modalidad: datosCongelados?.modalidad, categoria_precio_id: datosCongelados?.precioId,
            importe_unitario: dinero(datosCongelados?.importeCentavos),
            forma_pago_id: formaPago.id, forma_pago_elegida: Boolean(elegidas.get(empleadoId)),
            porcentaje_rd: dinero(formaPago.porcentajeRd),
            porcentaje_mt: dinero(formaPago.porcentajeMt), dias_periodo: empleado.diasPeriodo,
            dias_con_actividad: empleado.diasActividad, dias_falta: empleado.datos.diasFalta,
            horas: dinero(empleado.datos.centesimasHoras),
            remuneracion_bruta: dinero(calculo?.remuneracionBruta), descuento_faltas: dinero(calculo?.descuentoFaltas),
            base_calculo: dinero(calculo?.baseCalculo), base_relacion_dependencia: dinero(calculo?.parteRd),
            base_monotributo: dinero(calculo?.parteMonotributo), total_aportes: dinero(calculo?.totalAportes),
            total_contribuciones: dinero(calculo?.totalContribuciones),
            total_ajustes: dinero(calculo?.totalAjustes ?? ajustes.reduce((total, ajuste) => total + ajuste.importeCentavos, 0)),
            neto_relacion_dependencia: dinero(calculo?.netoRd), monto_monotributo: dinero(calculo?.parteMonotributo),
            neto_pagar: dinero(calculo?.netoPagar), costo_laboral: dinero(calculo?.costoLaboral),
            // TK-103 · RN-LIQ-52: sin divisor, el adicional del feriado
            // trabajado no se calcula y la línea queda con advertencia.
            estado: sinDetalleHorasExtra.has(empleadoId) ? "BLOQUEADA"
              : advertenciasDias.includes("FER-PAGO-SIN-DIVISOR") && alertas.estado === "OK"
                ? "ADVERTENCIA" : alertas.estado,
            alertas: [...alertas.bloqueos,
              ...(sinDetalleHorasExtra.has(empleadoId) ? ["HORAS_EXTRA_SIN_DETALLE"] : []),
              ...advertenciasDias,
              ...alertas.advertencias],
            detalles: [...detallesCalculados, ...detallesEtapaCalculados, ...ajustes.map((ajuste, orden) => ({
              tipo: ajuste.importeCentavos < 0 ? "DESCUENTO" : "BONIFICACION",
              descripcion: ajuste.descripcion, importe: dinero(Math.abs(ajuste.importeCentavos)), orden,
            }))],
            presentismo: propuestas.has(empleadoId) ? propuestas.get(empleadoId) : null,
          };
        });
        await tx.execute(sql`select private.guardar_generacion_planilla(
          ${periodo}::bigint, ${JSON.stringify(lineas)}::jsonb, ${empleado}::bigint
        )`);
        return { planillaId: idDe<"Planilla">(planillaId), ...resumirGeneracion(lineas) };
      });
    } catch (error) {
      const causa = error instanceof Error ? error.cause : undefined;
      if (causa instanceof Error && /^(AUT|LIQ)-[A-Z-]+$/.test(causa.message)) {
        throw new DomainError(causa.message);
      }
      throw error;
    }
  }

  async transicionar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, accion: TransicionPlanilla, motivo?: string) {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.transicionar_planilla(${periodo}::bigint, ${accion}, ${motivo ?? null}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la transición.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async confirmarPago(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, fecha: string) {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.confirmar_pago_planilla(${periodo}::bigint, ${fecha}::date) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la confirmación de pago.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  exportar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: ExportacionPlanilla | null }>(sql`
        select private.exportar_planilla(${periodo}::bigint) as datos
      `);
      return fila?.datos ?? null;
    });
  }
}

