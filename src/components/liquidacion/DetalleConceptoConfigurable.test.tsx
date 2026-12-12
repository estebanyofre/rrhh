import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DetalleConceptoConfigurable } from "./DetalleConceptoConfigurable";

it("UC-28 · RN-LIQ-04: muestra el porcentaje de la vigencia convirtiendo las milésimas (11000 → 11 %)", () => {
  const accion = vi.fn(async () => ({}));
  render(
    <DetalleConceptoConfigurable
      concepto={{
        id: 1, codigo: "BONO", nombre: "Bono", tipo: "BONIFICACION", alcance: "CATEGORIA",
        valores: [{
          id: 1, tasa: 11000, etapa: "BRUTO", base: "BRUTO_SIN_FALTAS", forma: "PORCENTAJE",
          montoCentavos: null, ordenAplicacion: 1,
          vigenteDesde: "2027-01-01", vigenteHasta: null,
        }],
        asignaciones: [],
      }}
      accionVigencia={accion}
      accionAsignacion={accion}
      empleados={[]}
      categorias={[]}
    />,
  );
  expect(screen.getByText(/Porcentaje: 11 %/)).toBeInTheDocument();
  expect(screen.queryByText(/11000/)).not.toBeInTheDocument();
});
