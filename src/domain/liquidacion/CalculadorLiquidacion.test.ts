import { expect, it } from "vitest";
import { calcularRemuneracionMensual, calcularRemuneracionHoraria, calcularDescuentoFaltas, calcularLinea } from "./CalculadorLiquidacion";

it("RN-LIQ-09 y RN-LIQ-18: prorratea la remuneración mensual y redondea half-up a centavos", () => {
  expect(calcularRemuneracionMensual(10000, 1, 30)).toBe(333);
  expect(calcularRemuneracionMensual(10005, 1, 30)).toBe(334);
  expect(calcularRemuneracionMensual(300000, 30, 30)).toBe(300000);
});

it("RN-LIQ-10 y RN-LIQ-18: multiplica el precio horario por las horas trabajadas y redondea a centavos", () => {
  expect(calcularRemuneracionHoraria(12345, 150)).toBe(18518);
  expect(calcularRemuneracionHoraria(10000, 0)).toBe(0);
  expect(calcularRemuneracionHoraria(10000, 16050)).toBe(1605000);
});

it("RN-LIQ-11: descuenta faltas mensuales sin exceder los días con actividad; no descuenta en modalidad horaria", () => {
  expect(calcularDescuentoFaltas("MENSUAL", 300000, 3, 20, 30)).toBe(30000);
  expect(calcularDescuentoFaltas("MENSUAL", 300000, 25, 20, 30)).toBe(200000);
  expect(calcularDescuentoFaltas("HORARIA", 300000, 3, 20, 30)).toBe(0);
});

it("RN-LIQ-12 a RN-LIQ-18: calcula la línea mixta con aportes y contribuciones solo sobre relación de dependencia", () => {
  expect(calcularLinea({
    modalidad: "MENSUAL", importeCentavos: 300000, diasConActividad: 30,
    baseDiasMes: 30, diasFalta: 3, centesimasHoras: 0, porcentajeRd: 5000,
    conceptos: [
      { codigo: "JUBILACION", tipo: "APORTE", tasa: 11000 },
      { codigo: "OBRA_SOCIAL", tipo: "APORTE", tasa: 3000 },
      { codigo: "PATRONAL", tipo: "CONTRIBUCION", tasa: 20000 },
    ],
    ajustesCentavos: [10000, -2000],
  })).toEqual({
    remuneracionBruta: 300000, remuneracionBrutaBasica: 300000, descuentoFaltas: 30000, baseCalculo: 270000,
    parteRd: 135000, parteMonotributo: 135000, detallesEtapa: [],
    detalles: [
      { codigo: "JUBILACION", tipo: "APORTE", base: 135000, tasa: 11000, importe: 14850 },
      { codigo: "OBRA_SOCIAL", tipo: "APORTE", base: 135000, tasa: 3000, importe: 4050 },
      { codigo: "PATRONAL", tipo: "CONTRIBUCION", base: 135000, tasa: 20000, importe: 27000 },
    ],
    totalAportes: 18900, totalContribuciones: 27000, totalAjustes: 8000,
    netoRd: 124100, netoPagar: 259100, costoLaboral: 305000,
  });
});

it("RN-LIQ-13 y RN-LIQ-18: redondea cada concepto antes de sumar y conserva la base al repartir", () => {
  const linea = calcularLinea({
    modalidad: "HORARIA", importeCentavos: 101, centesimasHoras: 100,
    diasConActividad: 1, baseDiasMes: 30, diasFalta: 1, porcentajeRd: 5000,
    conceptos: [
      { codigo: "A", tipo: "APORTE", tasa: 1000 },
      { codigo: "B", tipo: "APORTE", tasa: 1000 },
    ],
    ajustesCentavos: [],
  });
  expect(linea.parteRd).toBe(51);
  expect(linea.parteMonotributo).toBe(50);
  expect(linea.detalles.map((detalle) => detalle.importe)).toEqual([1, 1]);
  expect(linea.totalAportes).toBe(2);
  expect(linea.netoPagar).toBe(99);
});

it("RN-LIQ-18: rechaza ajustes cuyo acumulado intermedio excede el rango entero seguro", () => {
  expect(() => calcularLinea({
    modalidad: "MENSUAL", importeCentavos: 0, diasConActividad: 1, baseDiasMes: 30,
    diasFalta: 0, centesimasHoras: 0, porcentajeRd: 10000, conceptos: [],
    ajustesCentavos: [Number.MAX_SAFE_INTEGER, 2, -2],
  })).toThrow(RangeError);
});

it("RN-LIQ-17/18: conserva centavos cuando un costo intermedio excede el rango seguro", () => {
  const resultado = calcularLinea({
    modalidad: "HORARIA", importeCentavos: Number.MAX_SAFE_INTEGER, centesimasHoras: 100,
    diasConActividad: 1, baseDiasMes: 30, diasFalta: 0, porcentajeRd: 10000,
    conceptos: [{ codigo: "C", tipo: "CONTRIBUCION", tasa: 3 }],
    ajustesCentavos: [-270215977642],
  });
  expect(resultado.totalContribuciones).toBe(270215977642);
  expect(resultado.costoLaboral).toBe(Number.MAX_SAFE_INTEGER);
});
