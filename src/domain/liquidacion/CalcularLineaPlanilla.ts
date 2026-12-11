import { evaluarAlertasLiquidacion } from "./AlertasLiquidacion";
import { calcularLinea, type DatosCalculoLinea } from "./CalculadorLiquidacion";
import { esFechaCalendarioValida, seleccionarDatosVigentes } from "./SeleccionVigenciasLiquidacion";
import { seleccionarFormaPagoLinea, type FormaPagoLinea } from "./FormaPagoLinea";

interface DatosLinea {
  readonly periodoDesde: string;
  readonly periodoHasta: string;
  readonly ingreso: string;
  readonly egreso: string | null;
  readonly categorias: readonly { categoriaId: number; desde: string; hasta: string | null; modalidad: "MENSUAL" | "HORARIA" }[];
  readonly precios: readonly { categoriaId: number; precioId: number; desde: string; hasta: string | null; importeCentavos: number }[];
  readonly baseDiasMes: number;
  readonly diasFalta: number;
  readonly centesimasHoras: number | null;
  readonly formaPagoPredeterminada: FormaPagoLinea;
  readonly formaPagoElegida: FormaPagoLinea | null;
  readonly conceptos: readonly (Omit<DatosCalculoLinea["conceptos"][number], "tipo"> & {
    readonly tipo: "APORTE" | "CONTRIBUCION" | "BONIFICACION" | "DESCUENTO";
    readonly desde: string;
    readonly hasta: string | null;
    /** M4.1: los conceptos configurables traen su regla con ellos. */
    readonly etapa?: "BRUTO" | "NETO" | null;
    readonly base?: "BRUTO_SIN_FALTAS" | "BRUTO_CON_FALTAS" | "SALARIO_BASICO" | null;
    readonly forma?: "FIJO" | "PORCENTAJE" | null;
    readonly montoCentavos?: number | null;
    readonly ordenAplicacion?: number | null;
  })[];
  readonly ajustesCentavos: readonly number[];
  readonly tieneCuitCuil: boolean;
  readonly tieneCbu: boolean;
  readonly tieneAlias: boolean;
  readonly faltasPendientes: boolean;
}

/** RN-LIQ-06 a RN-LIQ-20: selecciona datos, calcula y evalúa la línea. */
export function calcularLineaPlanilla(datos: DatosLinea) {
  if (datos.conceptos.some((c) => !esFechaCalendarioValida(c.desde) ||
    (c.hasta !== null && (!esFechaCalendarioValida(c.hasta) || c.hasta < c.desde)))) {
    throw new RangeError("Las fechas de vigencia de las tasas son inválidas.");
  }
  const seleccion = seleccionarDatosVigentes(
    datos.periodoDesde, datos.periodoHasta, datos.ingreso, datos.egreso, datos.categorias, datos.precios,
  );
  if (!seleccion) return null;
  const formaPago = seleccionarFormaPagoLinea(datos.formaPagoPredeterminada, datos.formaPagoElegida);
  const ultimoDia = datos.egreso !== null && datos.egreso < datos.periodoHasta ? datos.egreso : datos.periodoHasta;
  const diasConActividad = Math.round(
    (Date.parse(`${ultimoDia}T00:00:00Z`) - Date.parse(`${seleccion.primerDiaTrabajado}T00:00:00Z`)) / 86400000,
  ) + 1;
  if (!Number.isSafeInteger(diasConActividad) || diasConActividad < 1) {
    throw new RangeError("Las fechas de actividad son inválidas.");
  }
  const categoria = datos.categorias.find((c) => c.categoriaId === seleccion.categoriaId &&
    c.desde <= seleccion.primerDiaTrabajado && (c.hasta === null || c.hasta >= seleccion.primerDiaTrabajado));
  const precio = datos.precios.find((p) => p.precioId === seleccion.precioId);
  const conceptosVigentes = datos.conceptos.filter((c) => c.desde <= seleccion.primerDiaTrabajado &&
    (c.hasta === null || c.hasta >= seleccion.primerDiaTrabajado));
  if (new Set(conceptosVigentes.map((c) => c.codigo)).size !== conceptosVigentes.length) {
    throw new RangeError("Hay tasas solapadas para un concepto.");
  }
  // M4.1 (RN-LIQ-33 a 37): los conceptos configurables van por su propio
  // camino (etapa/base/forma/orden); los aportes conservan el suyo.
  const aportesVigentes = conceptosVigentes
    .filter((c): c is typeof c & { tipo: "APORTE" | "CONTRIBUCION" } =>
      c.tipo === "APORTE" || c.tipo === "CONTRIBUCION")
    .map(({ codigo, tipo, tasa }) => ({ codigo, tipo, tasa }));
  const etapaVigente = conceptosVigentes
    .filter((c) => c.tipo === "BONIFICACION" || c.tipo === "DESCUENTO")
    .map((c) => ({
      codigo: c.codigo, tipo: c.tipo as "BONIFICACION" | "DESCUENTO",
      etapa: (c.etapa ?? "BRUTO") as "BRUTO" | "NETO",
      base: (c.base ?? "BRUTO_SIN_FALTAS") as "BRUTO_SIN_FALTAS" | "BRUTO_CON_FALTAS" | "SALARIO_BASICO",
      forma: (c.forma ?? "PORCENTAJE") as "FIJO" | "PORCENTAJE",
      montoCentavos: c.montoCentavos ?? 0, tasa: c.tasa ?? 0,
      orden: c.ordenAplicacion ?? 0,
    }));
  const calculo = categoria && precio && (categoria.modalidad !== "HORARIA" || datos.centesimasHoras !== null)
    ? calcularLinea({
      modalidad: categoria.modalidad, importeCentavos: precio.importeCentavos,
      diasConActividad, baseDiasMes: datos.baseDiasMes, diasFalta: datos.diasFalta,
      centesimasHoras: datos.centesimasHoras ?? 0, porcentajeRd: formaPago.porcentajeRd,
      conceptos: aportesVigentes, conceptosEtapa: etapaVigente,
      ajustesCentavos: datos.ajustesCentavos,
    })
    : null;
  const alertas = evaluarAlertasLiquidacion({
    tieneCategoria: Boolean(categoria), tienePrecio: Boolean(precio),
    modalidad: categoria?.modalidad ?? null, horas: datos.centesimasHoras, porcentajeRd: formaPago.porcentajeRd,
    tieneCuitCuil: datos.tieneCuitCuil, tieneCbu: datos.tieneCbu,
    tieneAlias: datos.tieneAlias, faltasPendientes: datos.faltasPendientes,
    netoPagar: calculo?.netoPagar ?? 0,
    bajaEnPeriodo: datos.egreso !== null && datos.egreso >= datos.periodoDesde && datos.egreso <= datos.periodoHasta,
    precioCambioEnPeriodo: Boolean(precio && datos.precios.some((p) =>
      p.categoriaId === precio.categoriaId && p.desde >= datos.periodoDesde && p.desde <= datos.periodoHasta &&
      datos.precios.some((anterior) => anterior.categoriaId === p.categoriaId && anterior.desde < p.desde))),
  });
  const datosCongelados = categoria ? {
    categoriaId: categoria.categoriaId,
    modalidad: categoria.modalidad,
    precioId: precio?.precioId ?? null,
    importeCentavos: precio?.importeCentavos ?? null,
  } : null;
  return { seleccion, formaPago, datosCongelados, calculo, alertas };
}
