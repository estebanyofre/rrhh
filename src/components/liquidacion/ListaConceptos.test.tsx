import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ListaConceptos } from "./ListaConceptos";
import type { ConceptoVista } from "@/application/liquidacion/GestionarConceptos";

const concepto = (id: number, codigo: string, tasa: number): ConceptoVista => ({
  id, codigo, nombre: codigo, tipo: "APORTE", alcance: "EMPLEADO", orden: 1, activo: true,
  valores: [{
    id, tasa, vigenteDesde: "2027-01-01", vigenteHasta: null,
    etapa: null, base: null, forma: null, montoCentavos: null, ordenAplicacion: null,
  }],
  asignaciones: [],
});

it("UC-28 · RN-LIQ-04: muestra la tasa en milésimas como porcentaje es-AR (11000 → 11 %)", () => {
  render(
    <ListaConceptos
      conceptos={[concepto(1, "JUBILACION", 11000), concepto(2, "INSSJP", 11750)]}
      filtros={{ q: "", tipo: "", etapa: "", estado: "" }}
      rutaDetalle={(id) => `/liquidacion/conceptos?vista=detalle&id=${id}`}
    />,
  );
  expect(screen.getByText("11 %")).toBeInTheDocument();
  expect(screen.getByText("11,75 %")).toBeInTheDocument();
  expect(screen.queryByText(/11000/)).not.toBeInTheDocument();
});
