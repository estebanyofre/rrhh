import { expect, it } from "vitest";
import { evaluarAlertasLiquidacion, type DatosAlertasLiquidacion } from "./AlertasLiquidacion";

const valido: DatosAlertasLiquidacion = {
  tieneCategoria: true, tienePrecio: true, modalidad: "MENSUAL", horas: null,
  porcentajeRd: 5000, tieneCuitCuil: true, tieneCbu: true,
  tieneAlias: false, faltasPendientes: false, netoPagar: 100,
  bajaEnPeriodo: false, precioCambioEnPeriodo: false,
};

it.each([
  ["categoria", { tieneCategoria: false }, "SIN_CATEGORIA"],
  ["precio", { tienePrecio: false }, "SIN_PRECIO"],
  ["horas", { modalidad: "HORARIA" as const, horas: null }, "SIN_HORAS"],
  ["CUIT/CUIL", { tieneCuitCuil: false }, "SIN_CUIT_CUIL"],
  ["CBU o alias", { tieneCbu: false, tieneAlias: false }, "SIN_DATOS_PAGO"],
  ["faltas pendientes", { faltasPendientes: true }, "FALTAS_PENDIENTES"],
])("RN-LIQ-19: bloquea por falta de %s", (_, cambio, codigo) => {
  expect(evaluarAlertasLiquidacion({ ...valido, ...cambio })).toEqual({
    estado: "BLOQUEADA", bloqueos: [codigo], advertencias: [],
  });
});

it.each([
  ["neto negativo", { netoPagar: -1 }, "NETO_NEGATIVO"],
  ["baja", { bajaEnPeriodo: true }, "BAJA_EN_PERIODO"],
  ["cambio de precio", { precioCambioEnPeriodo: true }, "PRECIO_CAMBIO_EN_PERIODO"],
])("RN-LIQ-20: advierte por %s", (_, cambio, codigo) => {
  expect(evaluarAlertasLiquidacion({ ...valido, ...cambio })).toEqual({
    estado: "ADVERTENCIA", bloqueos: [], advertencias: [codigo],
  });
});

it("RN-LIQ-19: cero horas es una carga válida y el alias reemplaza al CBU", () => {
  expect(evaluarAlertasLiquidacion({
    ...valido, modalidad: "HORARIA", horas: 0, tieneCbu: false, tieneAlias: true,
  }).estado).toBe("OK");
});

it("RN-LIQ-19: el CUIT/CUIL es obligatorio en cualquier forma de pago, porque CUIL y CUIT son el mismo número", () => {
  for (const porcentajeRd of [0, 5000, 10000]) {
    expect(evaluarAlertasLiquidacion({ ...valido, porcentajeRd, tieneCuitCuil: false }).bloqueos)
      .toEqual(["SIN_CUIT_CUIL"]);
  }
});

it("RN-LIQ-19 y RN-LIQ-20: un bloqueo prevalece sobre las advertencias sin ocultarlas", () => {
  expect(evaluarAlertasLiquidacion({ ...valido, tienePrecio: false, netoPagar: -1 })).toEqual({
    estado: "BLOQUEADA", bloqueos: ["SIN_PRECIO"], advertencias: ["NETO_NEGATIVO"],
  });
});
