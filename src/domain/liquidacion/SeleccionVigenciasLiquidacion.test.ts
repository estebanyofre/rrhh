import { expect, it } from "vitest";
import { seleccionarDatosVigentes } from "./SeleccionVigenciasLiquidacion";

const categorias = [
  { categoriaId: 1, desde: "2024-01-01", hasta: "2025-01-14" },
  { categoriaId: 2, desde: "2025-01-15", hasta: null },
];
const precios = [
  { categoriaId: 1, precioId: 11, desde: "2025-01-01", hasta: null },
  { categoriaId: 2, precioId: 21, desde: "2025-01-01", hasta: "2025-01-19" },
  { categoriaId: 2, precioId: 22, desde: "2025-01-20", hasta: null },
];

it("RN-LIQ-06 y RN-LIQ-07: usa el primer día trabajado y sus vigencias inclusivas", () => {
  expect(seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2025-01-15", null, categorias, precios))
    .toEqual({ primerDiaTrabajado: "2025-01-15", categoriaId: 2, precioId: 21 });
  expect(seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2024-01-01", "2025-01-14", categorias, precios))
    .toEqual({ primerDiaTrabajado: "2025-01-01", categoriaId: 1, precioId: 11 });
});

it("RN-LIQ-06: excluye a quien no tuvo días activos en el período", () => {
  expect(seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2025-02-01", null, categorias, precios)).toBeNull();
  expect(seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2024-01-01", "2024-12-31", categorias, precios)).toBeNull();
});

it("RN-LIQ-07 y RN-LIQ-19: conserva la ausencia de categoría o precio para bloquear la línea", () => {
  expect(seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2024-01-01", null, [], precios))
    .toEqual({ primerDiaTrabajado: "2025-01-01", categoriaId: null, precioId: null });
  expect(seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2025-01-15", null, categorias, []))
    .toEqual({ primerDiaTrabajado: "2025-01-15", categoriaId: 2, precioId: null });
});

it("RN-LIQ-07: rechaza asignaciones de categoría o precios simultáneamente vigentes", () => {
  expect(() => seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2025-01-15", null, [
    ...categorias,
    { categoriaId: 3, desde: "2025-01-01", hasta: null },
  ], precios)).toThrow(RangeError);
  expect(() => seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2025-01-15", null, categorias, [
    ...precios,
    { categoriaId: 2, precioId: 23, desde: "2025-01-01", hasta: "2025-01-19" },
  ])).toThrow(RangeError);
});

it("RN-LIQ-07: rechaza fechas inválidas y rangos invertidos en las vigencias recibidas", () => {
  expect(() => seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2025-01-15", null,
    [{ categoriaId: 1, desde: "2025-00-01", hasta: null }], precios)).toThrow(RangeError);
  expect(() => seleccionarDatosVigentes("2025-01-01", "2025-01-31", "2025-01-15", null,
    categorias, [{ categoriaId: 2, precioId: 21, desde: "2025-01-20", hasta: "2025-01-10" }]))
    .toThrow(RangeError);
});
