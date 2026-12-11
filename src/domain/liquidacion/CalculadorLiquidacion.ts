/**
 * RN-LIQ-09 y RN-LIQ-18: prorratea centavos enteros y redondea half-up.
 * BigInt evita perder precisión en la multiplicación intermedia.
 */
export function calcularRemuneracionMensual(
  importeCentavos: number,
  diasConActividad: number,
  baseDiasMes: number,
): number {
  if (!Number.isSafeInteger(importeCentavos) || importeCentavos < 0 ||
      !Number.isSafeInteger(diasConActividad) || diasConActividad < 0 ||
      !Number.isSafeInteger(baseDiasMes) || baseDiasMes <= 0) {
    throw new RangeError("El importe, los días y la base deben ser enteros válidos.");
  }
  const numerador = BigInt(importeCentavos) * BigInt(diasConActividad);
  const divisor = BigInt(baseDiasMes);
  const resultado = (numerador * 2n + divisor) / (divisor * 2n);
  if (resultado > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("La remuneración excede el rango seguro.");
  }
  return Number(resultado);
}

/** RN-LIQ-10: las horas se expresan en centésimas, el importe en centavos. */
export function calcularRemuneracionHoraria(importeCentavos: number, centesimasHoras: number): number {
  return calcularRemuneracionMensual(importeCentavos, centesimasHoras, 100);
}

/** RN-LIQ-11: el descuento mensual no supera los días con actividad. */
export function calcularDescuentoFaltas(
  modalidad: "MENSUAL" | "HORARIA",
  importeCentavos: number,
  diasFalta: number,
  diasConActividad: number,
  baseDiasMes: number,
): number {
  if (!Number.isSafeInteger(diasFalta) || diasFalta < 0 ||
      !Number.isSafeInteger(diasConActividad) || diasConActividad < 0) {
    throw new RangeError("Los días deben ser enteros no negativos.");
  }
  if (modalidad === "HORARIA") return 0;
  return calcularRemuneracionMensual(importeCentavos, Math.min(diasFalta, diasConActividad), baseDiasMes);
}

export interface DatosCalculoLinea {
  readonly modalidad: "MENSUAL" | "HORARIA";
  readonly importeCentavos: number;
  readonly diasConActividad: number;
  readonly baseDiasMes: number;
  readonly diasFalta: number;
  readonly centesimasHoras: number;
  /** Centésimas de punto porcentual: 50 % = 5000. */
  readonly porcentajeRd: number;
  /** Las tasas vigentes al primer día trabajado, en milésimas de punto. */
  readonly conceptos: readonly {
    readonly codigo: string;
    readonly tipo: "APORTE" | "CONTRIBUCION";
    readonly tasa: number;
  }[];
  /**
   * M4.1 · RN-LIQ-33 a RN-LIQ-37: conceptos configurables por etapa (bruto o
   * neto), con base, forma fija o porcentual y orden de aplicación.
   */
  readonly conceptosEtapa?: readonly ConceptoEtapaCalculo[];
  readonly ajustesCentavos: readonly number[];
}

export type EtapaConcepto = "BRUTO" | "NETO";
export type BaseConcepto = "BRUTO_SIN_FALTAS" | "BRUTO_CON_FALTAS" | "SALARIO_BASICO";
export type FormaConcepto = "FIJO" | "PORCENTAJE";

export interface ConceptoEtapaCalculo {
  readonly codigo: string;
  readonly tipo: "BONIFICACION" | "DESCUENTO";
  readonly etapa: EtapaConcepto;
  readonly base: BaseConcepto;
  readonly forma: FormaConcepto;
  readonly montoCentavos: number;
  /** Milésimas de punto porcentual: 10 % = 10000. No se usa con forma FIJO. */
  readonly tasa: number;
  readonly orden: number;
}

export interface DetalleEtapaCalculo {
  readonly codigo: string;
  readonly tipo: "BONIFICACION" | "DESCUENTO";
  readonly etapa: EtapaConcepto;
  readonly base: BaseConcepto;
  /** Importe de la base resuelta al aplicar el concepto, en centavos. */
  readonly baseImporte: number;
  readonly forma: FormaConcepto;
  readonly montoCentavos: number;
  readonly tasa: number;
  readonly orden: number;
  readonly importe: number;
}

/** RN-LIQ-35: la base se resuelve antes de aplicar el concepto y nunca lo incluye. */
function resolverBase(
  base: BaseConcepto, brutoSinFaltas: number, descuentoFaltas: number, salarioBasico: number,
): number {
  switch (base) {
    case "BRUTO_SIN_FALTAS": return brutoSinFaltas;
    case "BRUTO_CON_FALTAS": return brutoSinFaltas - descuentoFaltas;
    case "SALARIO_BASICO": return salarioBasico;
  }
}

/** RN-LIQ-34/35: importe de un concepto por etapa, half-up en centavos. */
function importeConceptoEtapa(
  concepto: ConceptoEtapaCalculo, baseImporte: number,
): number {
  return concepto.forma === "FIJO"
    ? concepto.montoCentavos
    : calcularRemuneracionMensual(baseImporte, concepto.tasa, 100000);
}

/** RN-LIQ-09 a RN-LIQ-18 y M4.1 (RN-LIQ-33 a RN-LIQ-37): cálculo puro de una línea. */
export function calcularLinea(datos: DatosCalculoLinea) {
  const conceptosEtapa = datos.conceptosEtapa ?? [];
  if (!Number.isSafeInteger(datos.porcentajeRd) || datos.porcentajeRd < 0 || datos.porcentajeRd > 10000 ||
      datos.conceptos.some((concepto) => !Number.isSafeInteger(concepto.tasa) || concepto.tasa < 0 || concepto.tasa > 100000) ||
      datos.ajustesCentavos.some((ajuste) => !Number.isSafeInteger(ajuste)) ||
      conceptosEtapa.some((concepto) => !Number.isSafeInteger(concepto.montoCentavos) || concepto.montoCentavos < 0 ||
        !Number.isSafeInteger(concepto.tasa) || concepto.tasa < 0 || concepto.tasa > 100000 ||
        !Number.isSafeInteger(concepto.orden) || concepto.orden < 0)) {
    throw new RangeError("Porcentajes, tasas, montos y órdenes deben ser enteros válidos.");
  }
  const remuneracionBrutaBasica = datos.modalidad === "MENSUAL"
    ? calcularRemuneracionMensual(datos.importeCentavos, datos.diasConActividad, datos.baseDiasMes)
    : calcularRemuneracionHoraria(datos.importeCentavos, datos.centesimasHoras);
  const descuentoFaltas = calcularDescuentoFaltas(
    datos.modalidad, datos.importeCentavos, datos.diasFalta, datos.diasConActividad, datos.baseDiasMes,
  );

  // RN-LIQ-36: la etapa bruto actúa antes de aportes y contribuciones.
  // RN-LIQ-35/37: se aplica por el orden configurado y cada base se resuelve
  // al momento de aplicar ese concepto, sin incluirlo a él mismo.
  const detallesEtapa: DetalleEtapaCalculo[] = [];
  let brutoAcumulado = remuneracionBrutaBasica;
  let netoBonificaciones = 0;
  let netoDescuentos = 0;
  const ordenados = [...conceptosEtapa].sort((a, b) =>
    a.orden - b.orden || (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0));
  for (const concepto of ordenados) {
    const baseImporte = resolverBase(concepto.base, brutoAcumulado, descuentoFaltas, remuneracionBrutaBasica);
    const importe = importeConceptoEtapa(concepto, baseImporte);
    if (concepto.etapa === "BRUTO") {
      brutoAcumulado = concepto.tipo === "BONIFICACION" ? brutoAcumulado + importe : brutoAcumulado - importe;
    } else if (concepto.tipo === "BONIFICACION") {
      netoBonificaciones += importe;
    } else {
      netoDescuentos += importe;
    }
    detallesEtapa.push({
      codigo: concepto.codigo, tipo: concepto.tipo, etapa: concepto.etapa, base: concepto.base,
      baseImporte, forma: concepto.forma, montoCentavos: concepto.montoCentavos,
      tasa: concepto.tasa, orden: concepto.orden, importe,
    });
  }
  const remuneracionBruta = brutoAcumulado;
  const baseCalculo = remuneracionBruta - descuentoFaltas;
  if (baseCalculo < 0) throw new RangeError("La remuneración bruta no puede quedar negativa.");
  const parteRd = calcularRemuneracionMensual(baseCalculo, datos.porcentajeRd, 10000);
  const parteMonotributo = baseCalculo - parteRd;
  const detalles = datos.conceptos.map(({ codigo, tipo, tasa }) => ({
    codigo, tipo, base: parteRd, tasa, importe: calcularRemuneracionMensual(parteRd, tasa, 100000),
  }));
  const totalAportes = detalles.filter((detalle) => detalle.tipo === "APORTE")
    .reduce((total, detalle) => total + detalle.importe, 0);
  const totalContribuciones = detalles.filter((detalle) => detalle.tipo === "CONTRIBUCION")
    .reduce((total, detalle) => total + detalle.importe, 0);
  const totalAjustes = datos.ajustesCentavos.reduce((total, ajuste) => {
    const siguiente = total + ajuste;
    if (!Number.isSafeInteger(siguiente)) throw new RangeError("El resultado excede el rango seguro.");
    return siguiente;
  }, 0);
  const netoRd = parteRd - totalAportes + totalAjustes;
  // RN-LIQ-36: la etapa neta actúa después y no alimenta su base; el costo
  // laboral la incluye porque es lo que el empleador paga o recupera.
  const netoPagar = netoRd + parteMonotributo + netoBonificaciones - netoDescuentos;
  const costoLaboralExacto = BigInt(baseCalculo) + BigInt(totalContribuciones) + BigInt(totalAjustes)
    + BigInt(netoBonificaciones) - BigInt(netoDescuentos);
  if (costoLaboralExacto > BigInt(Number.MAX_SAFE_INTEGER) ||
      costoLaboralExacto < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError("El resultado excede el rango seguro.");
  }
  const costoLaboral = Number(costoLaboralExacto);
  if ([totalAportes, totalContribuciones, totalAjustes, netoRd, netoPagar, costoLaboral]
    .some((importe) => !Number.isSafeInteger(importe))) {
    throw new RangeError("El resultado excede el rango seguro.");
  }
  return {
    remuneracionBruta, remuneracionBrutaBasica, descuentoFaltas, baseCalculo, parteRd, parteMonotributo,
    detalles, detallesEtapa, totalAportes, totalContribuciones, totalAjustes, netoRd, netoPagar, costoLaboral,
  };
}
