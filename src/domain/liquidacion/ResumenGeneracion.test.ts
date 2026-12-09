import { expect, it } from "vitest";
import { resumirGeneracion } from "./ResumenGeneracion";

it("UC-30: cuenta por separado las líneas bloqueadas y las que tienen advertencia", () => {
  const resultado = resumirGeneracion([
    { estado: "OK" },
    { estado: "ADVERTENCIA" },
    { estado: "BLOQUEADA" },
  ]);
  expect(resultado).toEqual({ bloqueadas: 1, advertencias: 1 });
});

it("UC-30: el resumen vacío no tiene bloqueos ni advertencias", () => {
  expect(resumirGeneracion([])).toEqual({ bloqueadas: 0, advertencias: 0 });
});
