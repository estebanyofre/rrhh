import { expect, it } from "vitest";
import { regenerarLineas } from "./RegenerarLineas";

const datos = {
  periodoDesde: "2025-01-01", periodoHasta: "2025-01-31", ingreso: "2020-01-01", egreso: null,
  categorias: [{ categoriaId: 1, desde: "2020-01-01", hasta: null, modalidad: "MENSUAL" as const }],
  precios: [{ categoriaId: 1, precioId: 2, desde: "2020-01-01", hasta: null, importeCentavos: 300000 }],
  baseDiasMes: 30, diasFalta: 0, centesimasHoras: null,
  formaPagoPredeterminada: { id: 1, porcentajeRd: 10000, porcentajeMt: 0 }, formaPagoElegida: null,
  conceptos: [], tieneCuil: true, tieneCuit: false, tieneCbu: true, tieneAlias: false, faltasPendientes: false,
};

it("UC-30 y RN-LIQ-22: recalcula las líneas conservando ajustes de empleados activos", () => {
  const resultado = regenerarLineas([
    { empleadoId: 1, ajustes: [{ descripcion: "Corrección", importeCentavos: 1200 }] },
    { empleadoId: 2, ajustes: [{ descripcion: "Anterior", importeCentavos: 500 }] },
  ], [
    { empleadoId: 1, datos },
    { empleadoId: 3, datos },
  ]);
  expect(resultado).toHaveLength(2);
  expect(resultado[0]?.ajustes).toEqual([{ descripcion: "Corrección", importeCentavos: 1200 }]);
  expect(resultado[0]?.linea.calculo?.totalAjustes).toBe(1200);
  expect(resultado[1]?.ajustes).toEqual([]);
  expect(resultado[1]?.linea.calculo?.totalAjustes).toBe(0);
});

it("RN-LIQ-06/22: no genera ni conserva ajustes de quien no trabajó en el período", () => {
  const resultado = regenerarLineas(
    [{ empleadoId: 1, ajustes: [{ descripcion: "Anterior", importeCentavos: 500 }] }],
    [{ empleadoId: 1, datos: { ...datos, ingreso: "2025-02-01" } }],
  );
  expect(resultado).toEqual([]);
});
