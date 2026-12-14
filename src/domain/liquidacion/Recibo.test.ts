import { describe, expect, it } from "vitest";
import { camposObligatoriosFaltantes, exigirContenidoRecibo } from "./Recibo";

const completo = {
  empleador: "Empresa Demo S.A.",
  empleadorCuit: "30712345678",
  trabajador: "Ana Torres",
  trabajadorCuit: "27123456789",
  legajo: "000123",
  categoria: "Administrativo",
  fechaPago: "2026-03-05",
  neto: 850000.5,
};

describe("TK-74 · RN-REC-01: el contenido obligatorio del art. 138 se valida antes de emitir", () => {
  it("un recibo completo no tiene faltantes", () => {
    expect(camposObligatoriosFaltantes(completo)).toEqual([]);
    expect(() => exigirContenidoRecibo(completo)).not.toThrow();
  });

  it("detecta cada campo obligatorio ausente o vacío", () => {
    expect(camposObligatoriosFaltantes({ ...completo, empleador: null })).toEqual(["empleador"]);
    expect(camposObligatoriosFaltantes({ ...completo, empleadorCuit: "  " })).toEqual(["empleadorCuit"]);
    expect(camposObligatoriosFaltantes({ ...completo, trabajadorCuit: null })).toEqual(["trabajadorCuit"]);
    expect(camposObligatoriosFaltantes({ ...completo, categoria: null })).toEqual(["categoria"]);
    expect(camposObligatoriosFaltantes({ ...completo, fechaPago: "" })).toEqual(["fechaPago"]);
  });

  it("el neto cero es válido; el neto ausente no", () => {
    expect(camposObligatoriosFaltantes({ ...completo, neto: 0 })).toEqual([]);
    expect(camposObligatoriosFaltantes({ ...completo, neto: null })).toEqual(["neto"]);
  });

  it("exigir el contenido lanza REC-CONTENIDO-INCOMPLETO con el detalle", () => {
    expect(() => exigirContenidoRecibo({ ...completo, empleadorCuit: null, trabajador: null }))
      .toThrow(expect.objectContaining({ codigo: "REC-CONTENIDO-INCOMPLETO" }));
  });
});
