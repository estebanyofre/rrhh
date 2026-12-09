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
  readonly ajustesCentavos: readonly number[];
}

/** RN-LIQ-09 a RN-LIQ-18: cálculo monetario puro de una línea de planilla. */
export function calcularLinea(datos: DatosCalculoLinea) {
  if (!Number.isSafeInteger(datos.porcentajeRd) || datos.porcentajeRd < 0 || datos.porcentajeRd > 10000 ||
      datos.conceptos.some((concepto) => !Number.isSafeInteger(concepto.tasa) || concepto.tasa < 0 || concepto.tasa > 100000) ||
      datos.ajustesCentavos.some((ajuste) => !Number.isSafeInteger(ajuste))) {
    throw new RangeError("Porcentajes, tasas y ajustes deben ser enteros válidos.");
  }
  const remuneracionBruta = datos.modalidad === "MENSUAL"
    ? calcularRemuneracionMensual(datos.importeCentavos, datos.diasConActividad, datos.baseDiasMes)
    : calcularRemuneracionHoraria(datos.importeCentavos, datos.centesimasHoras);
  const descuentoFaltas = calcularDescuentoFaltas(
    datos.modalidad, datos.importeCentavos, datos.diasFalta, datos.diasConActividad, datos.baseDiasMes,
  );
  const baseCalculo = remuneracionBruta - descuentoFaltas;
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
  const netoPagar = netoRd + parteMonotributo;
  const costoLaboralExacto = BigInt(baseCalculo) + BigInt(totalContribuciones) + BigInt(totalAjustes);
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
    remuneracionBruta, descuentoFaltas, baseCalculo, parteRd, parteMonotributo, detalles,
    totalAportes, totalContribuciones, totalAjustes, netoRd, netoPagar, costoLaboral,
  };
}
