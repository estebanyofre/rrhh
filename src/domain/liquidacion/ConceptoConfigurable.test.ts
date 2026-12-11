import { describe, expect, it } from "vitest";
import { type TipoConceptoM41 } from "./ConceptoConfigurable";
import {
  validarAsignacionConcepto, validarConceptoM41, validarVigenciaM41,
} from "./ConceptoConfigurable";

const vigenciaBruto = {
  etapa: "BRUTO" as const, base: "BRUTO_SIN_FALTAS" as const,
  forma: "PORCENTAJE" as const, tasa: 10000, montoCentavos: null, vigenteDesde: "2027-01-01",
};

describe("validación del concepto configurable (RN-LIQ-33/34)", () => {
  it("acepta un concepto de etapa con sus datos completos y recorta los textos", () => {
    expect(validarConceptoM41({
      codigo: "  PREMIO  ", nombre: " Premo por producción ", tipo: "BONIFICACION",
      alcance: "EMPLEADO", orden: 5, vigencia: vigenciaBruto,
    })).toMatchObject({ codigo: "PREMIO", nombre: "Premo por producción", tipo: "BONIFICACION", orden: 5 });
  });

  it.each([
    ["codigo", { codigo: "   " }, "LIQ-CONCEPTO-CODIGO-REQUERIDO"],
    ["nombre", { nombre: "" }, "LIQ-CONCEPTO-NOMBRE-REQUERIDO"],
  ])("rechaza %s vacío con el código de campo", (_campo, cambio, codigo) => {
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "BONIFICACION", alcance: "EMPLEADO", orden: 1,
      vigencia: vigenciaBruto, ...cambio,
    })).toThrow(expect.objectContaining({ codigo }));
  });

  it("rechaza un tipo o alcance fuera de la taxonomía", () => {
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "OTRO" as TipoConceptoM41, alcance: "EMPLEADO", orden: 1, vigencia: vigenciaBruto,
    })).toThrow(expect.objectContaining({ codigo: "LIQ-CONCEPTO-ALCANCE-INVALIDO" }));
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "BONIFICACION", alcance: "TODOS" as "EMPLEADO", orden: 1, vigencia: vigenciaBruto,
    })).toThrow(expect.objectContaining({ codigo: "LIQ-CONCEPTO-ALCANCE-INVALIDO" }));
  });

  it("rechaza orden inválido", () => {
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "BONIFICACION", alcance: "EMPLEADO", orden: -1, vigencia: vigenciaBruto,
    })).toThrow(expect.objectContaining({ codigo: "LIQ-CONCEPTO-ORDEN-INVALIDO" }));
  });

  it("bonificación y descuento exigen etapa, base y forma", () => {
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "BONIFICACION", alcance: "EMPLEADO", orden: 1,
      vigencia: { ...vigenciaBruto, etapa: null },
    })).toThrow(expect.objectContaining({ codigo: "LIQ-CONCEPTO-ETAPA-REQUERIDA" }));
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "DESCUENTO", alcance: "CATEGORIA", orden: 1,
      vigencia: { ...vigenciaBruto, base: null },
    })).toThrow(expect.objectContaining({ codigo: "LIQ-CONCEPTO-BASE-REQUERIDA" }));
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "BONIFICACION", alcance: "CATEGORIA", orden: 1,
      vigencia: { ...vigenciaBruto, forma: null },
    })).toThrow(expect.objectContaining({ codigo: "LIQ-CONCEPTO-FORMA-REQUERIDA" }));
  });

  it("forma fija exige monto en centavos y porcentaje exige tasa", () => {
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "BONIFICACION", alcance: "EMPLEADO", orden: 1,
      vigencia: { ...vigenciaBruto, forma: "FIJO", tasa: null, montoCentavos: 0 },
    })).toThrow(expect.objectContaining({ codigo: "LIQ-CONCEPTO-MONTO-INVALIDO" }));
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "BONIFICACION", alcance: "EMPLEADO", orden: 1,
      vigencia: { ...vigenciaBruto, forma: "PORCENTAJE", tasa: 1000000 },
    })).toThrow(expect.objectContaining({ codigo: "LIQ-TASA-VALOR-INVALIDO" }));
    expect(() => validarConceptoM41({
      codigo: "PREMIO", nombre: "Premio", tipo: "BONIFICACION", alcance: "EMPLEADO", orden: 1,
      vigencia: { ...vigenciaBruto, forma: "PORCENTAJE", tasa: 5000, vigenteDesde: "2027-01-15" },
    })).toThrow(expect.objectContaining({ codigo: "LIQ-TASA-VIGENCIA-INVALIDA" }));
  });

  it("aportes y contribuciones no llevan etapa ni base", () => {
    const vigenciaAporte = { etapa: "BRUTO" as const, base: "SALARIO_BASICO" as const,
      forma: "PORCENTAJE" as const, tasa: 11000, montoCentavos: null, vigenteDesde: "2027-01-01" };
    expect(validarConceptoM41({
      codigo: "JUBILACION", nombre: "Jubilación", tipo: "APORTE", alcance: "CATEGORIA", orden: 1,
      vigencia: vigenciaAporte,
    })).toMatchObject({ vigencia: { etapa: null, base: null, forma: "PORCENTAJE", tasa: 11000 } });
  });

  it("la asignación exige exactamente uno de empleado o categoría", () => {
    expect(validarAsignacionConcepto({ empleadoId: 7, categoriaId: null, vigenteDesde: "2027-01-01", vigenteHasta: null }))
      .toMatchObject({ empleadoId: 7 });
    expect(() => validarAsignacionConcepto({ empleadoId: null, categoriaId: null, vigenteDesde: "2027-01-01", vigenteHasta: null }))
      .toThrow(expect.objectContaining({ codigo: "LIQ-ASIGNACION-INVALIDA" }));
    expect(() => validarAsignacionConcepto({ empleadoId: 7, categoriaId: 3, vigenteDesde: "2027-01-01", vigenteHasta: null }))
      .toThrow(expect.objectContaining({ codigo: "LIQ-ASIGNACION-INVALIDA" }));
    expect(() => validarAsignacionConcepto({ empleadoId: 7, categoriaId: null, vigenteDesde: "2027-13-01", vigenteHasta: null }))
      .toThrow(expect.objectContaining({ codigo: "LIQ-TASA-VIGENCIA-INVALIDA" }));
  });

  it("valida una nueva vigencia de etapa con la misma regla", () => {
    expect(validarVigenciaM41("BONIFICACION", vigenciaBruto)).toMatchObject({ etapa: "BRUTO", tasa: 10000 });
    expect(() => validarVigenciaM41("BONIFICACION", { ...vigenciaBruto, base: null }))
      .toThrow(expect.objectContaining({ codigo: "LIQ-CONCEPTO-BASE-REQUERIDA" }));
    // Un aporte mantiene su semántica: normaliza etapa/base a nulo.
    expect(validarVigenciaM41("APORTE", vigenciaBruto)).toMatchObject({ etapa: null, base: null, tasa: 10000 });
  });
});
