import { expect, it } from "vitest";
import { calcularLineaPlanilla } from "./CalcularLineaPlanilla";

const datos = {
  periodoDesde: "2025-01-01", periodoHasta: "2025-01-31", ingreso: "2025-01-15", egreso: null,
  categorias: [{ categoriaId: 2, desde: "2025-01-01", hasta: null, modalidad: "MENSUAL" as const }],
  precios: [
    { categoriaId: 2, precioId: 21, desde: "2025-01-01", hasta: "2025-01-19", importeCentavos: 300000 },
    { categoriaId: 2, precioId: 22, desde: "2025-01-20", hasta: null, importeCentavos: 600000 },
  ],
  baseDiasMes: 30, diasFalta: 2, centesimasHoras: null,
  formaPagoPredeterminada: { id: 1, porcentajeRd: 10000, porcentajeMt: 0 },
  formaPagoElegida: null,
  conceptos: [
    { codigo: "JUBILACION", tipo: "APORTE" as const, tasa: 11000, desde: "2025-01-01", hasta: "2025-01-19" },
    { codigo: "JUBILACION", tipo: "APORTE" as const, tasa: 20000, desde: "2025-01-20", hasta: null },
  ],
  ajustesCentavos: [], tieneCuil: true, tieneCuit: false, tieneCbu: true, tieneAlias: false,
  faltasPendientes: false,
};

it("RN-LIQ-06/07/09/11/14/20: selecciona precio al ingreso, calcula e informa cambio de precio", () => {
  const resultado = calcularLineaPlanilla(datos);
  expect(resultado?.seleccion).toEqual({ primerDiaTrabajado: "2025-01-15", categoriaId: 2, precioId: 21 });
  expect(resultado?.calculo).toMatchObject({
    remuneracionBruta: 170000, descuentoFaltas: 20000, baseCalculo: 150000,
    totalAportes: 16500, netoPagar: 133500,
  });
  expect(resultado?.alertas).toEqual({
    estado: "ADVERTENCIA", bloqueos: [], advertencias: ["PRECIO_CAMBIO_EN_PERIODO"],
  });
});

it("RN-LIQ-19: bloquea sin precio sin inventar importes monetarios", () => {
  const resultado = calcularLineaPlanilla({ ...datos, precios: [] });
  expect(resultado?.calculo).toBeNull();
  expect(resultado?.alertas.bloqueos).toContain("SIN_PRECIO");
  expect(resultado?.datosCongelados).toEqual({
    categoriaId: 2, modalidad: "MENSUAL", precioId: null, importeCentavos: null,
  });
});

it("RN-LIQ-19: bloquea la modalidad horaria sin horas y no inventa una carga de cero", () => {
  const resultado = calcularLineaPlanilla({
    ...datos, categorias: [{ categoriaId: 2, desde: "2025-01-01", hasta: null, modalidad: "HORARIA" }],
  });
  expect(resultado?.calculo).toBeNull();
  expect(resultado?.alertas.bloqueos).toContain("SIN_HORAS");
});

it("RN-LIQ-06: no genera línea cuando el empleado no trabajó en el período", () => {
  expect(calcularLineaPlanilla({ ...datos, ingreso: "2025-02-01" })).toBeNull();
});

it("RN-LIQ-06 y RN-LIQ-09: cuenta ambos extremos al ingresar y egresar durante febrero bisiesto", () => {
  const resultado = calcularLineaPlanilla({
    ...datos, periodoDesde: "2024-02-01", periodoHasta: "2024-02-29", ingreso: "2024-02-15", egreso: "2024-02-29",
    categorias: [{ categoriaId: 2, desde: "2024-01-01", hasta: null, modalidad: "MENSUAL" }],
    precios: [{ categoriaId: 2, precioId: 21, desde: "2024-01-01", hasta: null, importeCentavos: 300000 }],
    conceptos: [], diasFalta: 0,
  });
  expect(resultado?.calculo?.remuneracionBruta).toBe(150000);
  expect(resultado?.alertas.advertencias).toContain("BAJA_EN_PERIODO");
});

it("RN-LIQ-10/11/14: calcula horas y no descuenta faltas ni aplica tasas al monotributo", () => {
  const resultado = calcularLineaPlanilla({
    ...datos, categorias: [{ categoriaId: 2, desde: "2025-01-01", hasta: null, modalidad: "HORARIA" }],
    centesimasHoras: 150, formaPagoPredeterminada: { id: 3, porcentajeRd: 0, porcentajeMt: 10000 }, tieneCuil: false, tieneCuit: true,
  });
  expect(resultado?.calculo).toMatchObject({
    remuneracionBruta: 450000, descuentoFaltas: 0, parteRd: 0,
    parteMonotributo: 450000, totalAportes: 0, netoPagar: 450000,
  });
  expect(resultado?.alertas.bloqueos).toEqual([]);
});

it("RN-LIQ-19/20: mantiene alertas por faltas pendientes y neto negativo en la línea integrada", () => {
  const resultado = calcularLineaPlanilla({
    ...datos, faltasPendientes: true, ajustesCentavos: [-200000],
  });
  expect(resultado?.calculo?.netoPagar).toBe(-66500);
  expect(resultado?.alertas).toEqual({
    estado: "BLOQUEADA", bloqueos: ["FALTAS_PENDIENTES"],
    advertencias: ["NETO_NEGATIVO", "PRECIO_CAMBIO_EN_PERIODO"],
  });
});

it("RN-LIQ-19: una carga horaria de cero se calcula sin bloquear por horas ausentes", () => {
  const resultado = calcularLineaPlanilla({
    ...datos, categorias: [{ categoriaId: 2, desde: "2025-01-01", hasta: null, modalidad: "HORARIA" }],
    centesimasHoras: 0,
  });
  expect(resultado?.calculo?.remuneracionBruta).toBe(0);
  expect(resultado?.alertas.bloqueos).not.toContain("SIN_HORAS");
});

it("RN-LIQ-06: rechaza fechas calendario inexistentes y períodos invertidos", () => {
  expect(() => calcularLineaPlanilla({ ...datos, ingreso: "2025-02-30" })).toThrow(RangeError);
  expect(() => calcularLineaPlanilla({ ...datos, periodoDesde: "2025-02-01", periodoHasta: "2025-01-31" }))
    .toThrow(RangeError);
});

it("RN-LIQ-14: no calcula tasas cuya vigencia empieza después del primer día trabajado", () => {
  const resultado = calcularLineaPlanilla({
    ...datos,
    conceptos: [
      { codigo: "FUTURA", tipo: "APORTE", tasa: 10000, desde: "2025-01-16", hasta: null },
      { codigo: "VENCIDA", tipo: "APORTE", tasa: 10000, desde: "2024-01-01", hasta: "2025-01-14" },
    ],
  });
  expect(resultado?.calculo?.detalles).toEqual([]);
  expect(resultado?.calculo?.netoPagar).toBe(150000);
});

it("RN-LIQ-04/14: rechaza tasas simultáneamente vigentes para un mismo concepto", () => {
  expect(() => calcularLineaPlanilla({
    ...datos,
    conceptos: [
      { codigo: "JUBILACION", tipo: "APORTE", tasa: 11000, desde: "2025-01-01", hasta: null },
      { codigo: "JUBILACION", tipo: "APORTE", tasa: 12000, desde: "2025-01-01", hasta: null },
    ],
  })).toThrow(RangeError);
});

it("RN-LIQ-14: rechaza vigencias de tasas con fechas inválidas o rangos invertidos", () => {
  expect(() => calcularLineaPlanilla({
    ...datos,
    conceptos: [{ codigo: "A", tipo: "APORTE", tasa: 11000, desde: "2025-02-30", hasta: null }],
  })).toThrow(RangeError);
  expect(() => calcularLineaPlanilla({
    ...datos,
    conceptos: [{ codigo: "A", tipo: "APORTE", tasa: 11000, desde: "2025-02-01", hasta: "2025-01-01" }],
  })).toThrow(RangeError);
});

it("RN-LIQ-13/14/15/17: mantiene los ajustes en la parte RD aunque la base sea monotributista", () => {
  const resultado = calcularLineaPlanilla({
    ...datos, formaPagoPredeterminada: { id: 3, porcentajeRd: 0, porcentajeMt: 10000 },
    tieneCuil: false, tieneCuit: true, ajustesCentavos: [1000],
  });
  expect(resultado?.calculo).toMatchObject({
    parteRd: 0, parteMonotributo: 150000, totalAportes: 0,
    netoRd: 1000, netoPagar: 151000, costoLaboral: 151000,
  });
});

it("RN-LIQ-06/09: incluye el egreso en el primer día y prorratea un único día activo", () => {
  const resultado = calcularLineaPlanilla({
    ...datos, ingreso: "2024-01-01", egreso: "2025-01-01", diasFalta: 0,
  });
  expect(resultado?.seleccion.primerDiaTrabajado).toBe("2025-01-01");
  expect(resultado?.calculo?.remuneracionBruta).toBe(10000);
  expect(resultado?.alertas.advertencias).toContain("BAJA_EN_PERIODO");
});

it("RN-LIQ-14: incluye tasas cuyo inicio o fin coincide con el primer día trabajado", () => {
  const resultado = calcularLineaPlanilla({
    ...datos,
    conceptos: [
      { codigo: "INICIA", tipo: "APORTE", tasa: 1000, desde: "2025-01-15", hasta: null },
      { codigo: "FINALIZA", tipo: "APORTE", tasa: 2000, desde: "2025-01-01", hasta: "2025-01-15" },
    ],
  });
  expect(resultado?.calculo?.detalles).toEqual([
    { codigo: "INICIA", tipo: "APORTE", base: 150000, tasa: 1000, importe: 1500 },
    { codigo: "FINALIZA", tipo: "APORTE", base: 150000, tasa: 2000, importe: 3000 },
  ]);
});

it("RN-LIQ-20: advierte si el precio elegido cambió dentro del período antes del ingreso", () => {
  const resultado = calcularLineaPlanilla({
    ...datos,
    ingreso: "2025-01-25",
    precios: [
      { categoriaId: 2, precioId: 21, desde: "2024-12-01", hasta: "2025-01-19", importeCentavos: 300000 },
      { categoriaId: 2, precioId: 22, desde: "2025-01-20", hasta: null, importeCentavos: 600000 },
    ],
  });
  expect(resultado?.seleccion.precioId).toBe(22);
  expect(resultado?.alertas.advertencias).toContain("PRECIO_CAMBIO_EN_PERIODO");
});

it("RN-LIQ-20: advierte un cambio de precio que entra en vigencia el primer día del período", () => {
  const resultado = calcularLineaPlanilla({
    ...datos,
    precios: [
      { categoriaId: 2, precioId: 21, desde: "2024-12-01", hasta: "2024-12-31", importeCentavos: 200000 },
      { categoriaId: 2, precioId: 22, desde: "2025-01-01", hasta: null, importeCentavos: 300000 },
    ],
  });
  expect(resultado?.alertas.advertencias).toContain("PRECIO_CAMBIO_EN_PERIODO");
});

it("RN-LIQ-20: la primera carga de precio no es un cambio de precio", () => {
  const resultado = calcularLineaPlanilla({
    ...datos,
    precios: [{ categoriaId: 2, precioId: 22, desde: "2025-01-01", hasta: null, importeCentavos: 300000 }],
  });
  expect(resultado?.alertas.advertencias).not.toContain("PRECIO_CAMBIO_EN_PERIODO");
});

it("RN-LIQ-08/13/14: cambiar la forma de pago recalcula el reparto y los aportes", () => {
  const resultado = calcularLineaPlanilla({
    ...datos,
    formaPagoElegida: { id: 2, porcentajeRd: 5000, porcentajeMt: 5000 },
  });
  expect(resultado?.calculo).toMatchObject({
    baseCalculo: 150000, parteRd: 75000, parteMonotributo: 75000,
    totalAportes: 8250, netoPagar: 141750,
  });
});

it("RN-LIQ-21: la forma de pago calculada no cambia si luego se modifica la entrada", () => {
  const formaPagoElegida = { id: 2, porcentajeRd: 5000, porcentajeMt: 5000 };
  const resultado = calcularLineaPlanilla({ ...datos, formaPagoElegida });
  formaPagoElegida.porcentajeRd = 10000;
  formaPagoElegida.porcentajeMt = 0;

  expect(resultado?.formaPago).toEqual({ id: 2, porcentajeRd: 5000, porcentajeMt: 5000 });
  expect(resultado?.calculo?.parteRd).toBe(75000);
});

it("RN-LIQ-21: congela el precio y la modalidad usados aunque cambien los datos de entrada", () => {
  const categoria = { categoriaId: 2, desde: "2025-01-01", hasta: null, modalidad: "MENSUAL" as "MENSUAL" | "HORARIA" };
  const precio = { categoriaId: 2, precioId: 21, desde: "2025-01-01", hasta: null, importeCentavos: 300000 };
  const resultado = calcularLineaPlanilla({ ...datos, categorias: [categoria], precios: [precio] });
  categoria.modalidad = "HORARIA";
  precio.importeCentavos = 900000;

  expect(resultado?.datosCongelados).toEqual({
    categoriaId: 2, modalidad: "MENSUAL", precioId: 21, importeCentavos: 300000,
  });
  expect(resultado?.calculo?.remuneracionBruta).toBe(170000);
});
