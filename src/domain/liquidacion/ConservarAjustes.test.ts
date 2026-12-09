import { expect, it } from "vitest";
import { conservarAjustes } from "./ConservarAjustes";

it("RN-LIQ-22: conserva ajustes de empleados que siguen en la planilla y descarta los de quienes salen", () => {
  const lineasAnteriores = [
    { empleadoId: 1, ajustes: [{ descripcion: "Corrección", importeCentavos: -1200 }] },
    { empleadoId: 2, ajustes: [{ descripcion: "Adicional", importeCentavos: 5000 }] },
  ];
  const resultado = conservarAjustes(lineasAnteriores, [2, 3]);
  expect(resultado).toEqual([
    { empleadoId: 2, ajustes: [{ descripcion: "Adicional", importeCentavos: 5000 }] },
    { empleadoId: 3, ajustes: [] },
  ]);
  lineasAnteriores[1]!.ajustes[0]!.importeCentavos = 1;
  expect(resultado[0]?.ajustes[0]?.importeCentavos).toBe(5000);
});

it("RN-LIQ-22: rechaza empleados duplicados en cualquiera de las dos generaciones", () => {
  expect(() => conservarAjustes([], [1, 1])).toThrow(RangeError);
  expect(() => conservarAjustes([{ empleadoId: 1, ajustes: [] }, { empleadoId: 1, ajustes: [] }], [1]))
    .toThrow(RangeError);
});
