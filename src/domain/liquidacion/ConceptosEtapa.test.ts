import { describe, expect, it } from "vitest";
import { calcularLinea, type ConceptoEtapaCalculo } from "./CalculadorLiquidacion";

/** 10.000,00$ mensuales, 30 días, 100 % en relación de dependencia. */
const base = {
  modalidad: "MENSUAL" as const,
  importeCentavos: 1_000_000,
  diasConActividad: 30,
  baseDiasMes: 30,
  diasFalta: 0,
  centesimasHoras: 0,
  porcentajeRd: 10000,
  conceptos: [],
  ajustesCentavos: [],
};

const bruto = (datos: Partial<ConceptoEtapaCalculo> = {}): ConceptoEtapaCalculo => ({
  codigo: "PREMIO", tipo: "BONIFICACION", etapa: "BRUTO",
  base: "BRUTO_SIN_FALTAS", forma: "PORCENTAJE",
  montoCentavos: 0, tasa: 10000, orden: 1, ...datos,
});

describe("conceptos por etapa y base (RN-LIQ-34 a RN-LIQ-37)", () => {
  it("RN-LIQ-34: forma fija suma en la etapa bruto con su orden", () => {
    const resultado = calcularLinea({
      ...base,
      conceptosEtapa: [bruto({ forma: "FIJO", montoCentavos: 50_000, tasa: 0 })],
    });
    expect(resultado.remuneracionBruta).toBe(1_050_000);
    expect(resultado.detallesEtapa[0]).toMatchObject({
      codigo: "PREMIO", tipo: "BONIFICACION", etapa: "BRUTO", forma: "FIJO", orden: 1, importe: 50_000,
    });
    expect(resultado.baseCalculo).toBe(1_050_000);
    expect(resultado.netoPagar).toBe(1_050_000);
  });

  it("RN-LIQ-34: descuento bruto resta de la remuneración bruta", () => {
    const resultado = calcularLinea({
      ...base,
      conceptosEtapa: [bruto({ codigo: "ADELANTO", tipo: "DESCUENTO", forma: "FIJO", montoCentavos: 20_000, tasa: 0 })],
    });
    expect(resultado.remuneracionBruta).toBe(980_000);
    expect(resultado.baseCalculo).toBe(980_000);
  });

  it("RN-LIQ-35: la base bruto sin faltas ignora el descuento por faltas", () => {
    const resultado = calcularLinea({
      ...base, diasFalta: 10, // 10 días de falta descuentan 333_333,5 → 333_334
      conceptosEtapa: [bruto({ tasa: 10000 })],
    });
    const detalle = resultado.detallesEtapa[0];
    expect(detalle?.base).toBe("BRUTO_SIN_FALTAS");
    expect(detalle?.baseImporte).toBe(1_000_000);
    expect(detalle?.importe).toBe(100_000);
  });

  it("RN-LIQ-35: la base bruto con faltas resta el descuento de faltas", () => {
    const resultado = calcularLinea({
      ...base, diasFalta: 10, // descuento de faltas = 333.333 (half-up)
      conceptosEtapa: [bruto({ base: "BRUTO_CON_FALTAS", tasa: 10000 })],
    });
    const detalle = resultado.detallesEtapa[0];
    expect(detalle?.base).toBe("BRUTO_CON_FALTAS");
    // La base se resuelve al aplicar: bruto de 1.000.000 menos faltas.
    expect(detalle?.baseImporte).toBe(1_000_000 - resultado.descuentoFaltas);
    expect(detalle?.importe).toBe(66_667); // 10 % de 666.667, half-up
  });

  it("RN-LIQ-35: la base salario básico no incluye conceptos anteriores", () => {
    const resultado = calcularLinea({
      ...base,
      conceptosEtapa: [
        bruto({ codigo: "ANTERIOR", forma: "FIJO", montoCentavos: 100_000, tasa: 0, orden: 1 }),
        bruto({ codigo: "DESPUES", base: "SALARIO_BASICO", tasa: 10000, orden: 2 }),
      ],
    });
    const detalle = resultado.detallesEtapa.find((d) => d.codigo === "DESPUES");
    expect(detalle?.baseImporte).toBe(1_000_000); // básico puro, sin el anterior
    expect(resultado.remuneracionBruta).toBe(1_200_000); // básico + 100.000 + 100.000
  });

  it("RN-LIQ-35: la base bruto sin faltas incluye lo acumulado antes, por orden", () => {
    const resultado = calcularLinea({
      ...base,
      conceptosEtapa: [
        bruto({ codigo: "DESPUES", base: "BRUTO_SIN_FALTAS", tasa: 10000, orden: 2 }),
        bruto({ codigo: "ANTERIOR", forma: "FIJO", montoCentavos: 100_000, tasa: 0, orden: 1 }),
      ],
    });
    const detalle = resultado.detallesEtapa.find((d) => d.codigo === "DESPUES");
    expect(detalle?.baseImporte).toBe(1_100_000); // bruto acumulado al aplicar, con el anterior
    expect(resultado.detallesEtapa.map((d) => d.codigo)).toEqual(["ANTERIOR", "DESPUES"]);
  });

  it("RN-LIQ-35: la base nunca incluye el propio concepto", () => {
    const resultado = calcularLinea({
      ...base,
      conceptosEtapa: [bruto({ tasa: 10000 })],
    });
    // 10 % sobre 1.000.000 (sin contar el propio 10 %) = 100.000, no 111.111.
    expect(resultado.detallesEtapa[0]?.importe).toBe(100_000);
  });

  it("RN-LIQ-36: la etapa bruto actúa antes de aportes y contribuciones", () => {
    const resultado = calcularLinea({
      ...base,
      conceptos: [{ codigo: "OBRA_SOCIAL", tipo: "APORTE", tasa: 30000 }],
      conceptosEtapa: [bruto({ forma: "FIJO", montoCentavos: 100_000, tasa: 0 })],
    });
    expect(resultado.parteRd).toBe(1_100_000); // el bruto con el concepto
    expect(resultado.detalles[0]).toMatchObject({ codigo: "OBRA_SOCIAL", base: 1_100_000, importe: 330_000 });
    expect(resultado.totalAportes).toBe(330_000);
    expect(resultado.netoPagar).toBe(1_100_000 - 330_000);
  });

  it("RN-LIQ-36: la etapa neta actúa después y no alimenta aportes ni contribuciones", () => {
    const resultado = calcularLinea({
      ...base,
      conceptos: [
        { codigo: "OBRA_SOCIAL", tipo: "APORTE", tasa: 30000 },
        { codigo: "JUBILACION_C", tipo: "CONTRIBUCION", tasa: 20000 },
      ],
      conceptosEtapa: [bruto({ codigo: "BONIF_NETO", etapa: "NETO", forma: "FIJO", montoCentavos: 90_000, tasa: 0 })],
    });
    expect(resultado.remuneracionBruta).toBe(1_000_000); // el neto no cambia el bruto
    expect(resultado.parteRd).toBe(1_000_000);
    expect(resultado.totalAportes).toBe(300_000);
    expect(resultado.totalContribuciones).toBe(200_000);
    expect(resultado.netoPagar).toBe(1_000_000 - 300_000 + 90_000);
    // El costo laboral paga la bonificación neta: bruto + contribuciones + neto bonificado.
    expect(resultado.costoLaboral).toBe(1_000_000 + 200_000 + 90_000);
    const detalle = resultado.detallesEtapa[0];
    expect(detalle).toMatchObject({ etapa: "NETO", tipo: "BONIFICACION", importe: 90_000 });
  });

  it("RN-LIQ-36: aportes y contribuciones preservan su semántica solo sobre la parte RD", () => {
    const resultado = calcularLinea({
      ...base, porcentajeRd: 8000, // 80 % RD / 20 % monotributo
      conceptos: [{ codigo: "OBRA_SOCIAL", tipo: "APORTE", tasa: 30000 }],
      conceptosEtapa: [bruto({ forma: "FIJO", montoCentavos: 100_000, tasa: 0 })],
    });
    expect(resultado.parteRd).toBe(880_000); // 80 % del bruto con el concepto
    expect(resultado.parteMonotributo).toBe(220_000);
    expect(resultado.totalAportes).toBe(264_000); // 30 % solo de la parte RD
    expect(resultado.netoPagar).toBe(880_000 - 264_000 + 220_000);
  });

  it("RN-LIQ-37: el orden es el configurado y no el de la lista", () => {
    const resultado = calcularLinea({
      ...base,
      conceptosEtapa: [
        bruto({ codigo: "SEGUNDO", base: "BRUTO_SIN_FALTAS", tasa: 10000, orden: 2 }),
        bruto({ codigo: "PRIMERO", base: "BRUTO_SIN_FALTAS", tasa: 10000, orden: 1 }),
      ],
    });
    // Primero 10 % de 1.000.000 = 100.000; después 10 % de 1.100.000 = 110.000.
    expect(resultado.detallesEtapa.map((d) => [d.codigo, d.importe])).toEqual([      ["PRIMERO", 100_000], ["SEGUNDO", 110_000],
    ]);
    expect(resultado.remuneracionBruta).toBe(1_210_000);
  });

  it("redondea half-up en centavos con la tasa en milésimas", () => {
    const resultado = calcularLinea({
      ...base,
      conceptosEtapa: [bruto({ base: "SALARIO_BASICO", tasa: 3333 })], // 3,333 % de 1.000.000 = 33.330
    });
    expect(resultado.detallesEtapa[0]?.importe).toBe(33_330);
  });

  it("valida los datos de la vigencia: orden, tasa y monto enteros válidos", () => {
    expect(() => calcularLinea({ ...base, conceptosEtapa: [bruto({ orden: 1.5 })] }))
      .toThrow(RangeError);
    expect(() => calcularLinea({ ...base, conceptosEtapa: [bruto({ forma: "FIJO", tasa: 0, montoCentavos: -1 })] }))
      .toThrow(RangeError);
  });

  it("sin conceptos por etapa el resultado es igual al cálculo vigente", () => {
    const sinEtapa = calcularLinea({
      ...base, conceptos: [{ codigo: "OBRA_SOCIAL", tipo: "APORTE", tasa: 30000 }],
      ajustesCentavos: [5_000, -2_000],
    });
    expect(sinEtapa.remuneracionBruta).toBe(1_000_000);
    expect(sinEtapa.detallesEtapa).toEqual([]);
    expect(sinEtapa.netoPagar).toBe(1_000_000 - 300_000 + 3_000);
    expect(sinEtapa.costoLaboral).toBe(1_000_000 + 3_000);
  });
});
