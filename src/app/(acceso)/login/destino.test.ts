import { describe, expect, it } from "vitest";
import { destinoSeguro } from "./destino";

describe("destino después del acceso", () => {
  it("conserva solo rutas internas", () => {
    expect(destinoSeguro("/administracion/unidades")).toBe("/administracion/unidades");
    expect(destinoSeguro("/personal/empleados?estado=activo")).toBe("/personal/empleados?estado=activo");
    expect(destinoSeguro(undefined)).toBe("/");
  });

  it("rechaza destinos externos y formas ambiguas", () => {
    for (const valor of ["https://ejemplo.com", "//ejemplo.com", "/\\ejemplo.com", "javascript:alert(1)", ""]) {
      expect(destinoSeguro(valor)).toBe("/");
    }
  });
});
