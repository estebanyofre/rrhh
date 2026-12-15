import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { PorcentajeDiaEspecialVista } from "@/application/liquidacion/PagoDiasEspeciales";
import {
  PorcentajesDiasEspeciales,
  type EstadoPorcentajeDiaEspecial,
} from "./PorcentajesDiasEspeciales";

/**
 * TK-103 · UC-101 (RN-LIQ-51): una fila por caso con nombre claro, porcentaje
 * vigente y desde en DD/MM/AAAA, historial, advertencia del contador y
 * formulario de nueva vigencia.
 */

const empresa = 1 as PorcentajeDiaEspecialVista["empresaId"];

const porcentajes: readonly PorcentajeDiaEspecialVista[] = [
  {
    empresaId: empresa, caso: "FERIADO_TRABAJADO", milesimas: 100000,
    vigenteDesde: "2020-01-01", vigenteHasta: null, motivo: "Valor inicial",
  },
  {
    empresaId: empresa, caso: "NO_LABORABLE_TRABAJADO", milesimas: 50000,
    vigenteDesde: "2026-01-01", vigenteHasta: "2026-11-30", motivo: "Criterio anterior",
  },
  {
    empresaId: empresa, caso: "NO_LABORABLE_TRABAJADO", milesimas: 0,
    vigenteDesde: "2026-12-01", vigenteHasta: null, motivo: null,
  },
];

function preparar() {
  const accion = vi.fn<
    (estado: EstadoPorcentajeDiaEspecial, form: FormData) => Promise<EstadoPorcentajeDiaEspecial>
  >(async () => ({}));
  render(<PorcentajesDiasEspeciales porcentajes={porcentajes} accion={accion} />);
  return { accion };
}

it("TK-103 · UC-101: muestra los cuatro casos con nombre claro, vigente e historial", () => {
  preparar();
  for (const nombre of [
    "Feriado trabajado (adicional)",
    "Feriado no trabajado (modalidad horaria)",
    "Día no laborable trabajado (adicional)",
    "Día no laborable no trabajado con pago",
  ]) {
    // El nombre aparece en la fila del caso y en las opciones del formulario.
    expect(screen.getAllByText(nombre).length).toBeGreaterThan(0);
  }
  expect(screen.getByText(/Vigente: 100 % · desde 01\/01\/2020/)).toBeInTheDocument();
  expect(screen.getByText(/Vigente: 0 % · desde 01\/12\/2026/)).toBeInTheDocument();
  expect(screen.getByText(/Historial: 50 % · desde 01\/01\/2026 hasta 30\/11\/2026/)).toBeInTheDocument();
});

it("TK-103 · UC-101: advierte que los valores iniciales deben validarlos el contador", () => {
  preparar();
  expect(screen.getByText(/Los valores iniciales \(art\. 166 y 167 LCT\) deben ser validados por el contador/))
    .toBeInTheDocument();
});

it("TK-103 · UC-101: el formulario manda caso, porcentaje, vigente desde DD/MM/AAAA y motivo", async () => {
  const usuario = userEvent.setup();
  const { accion } = preparar();

  await usuario.selectOptions(screen.getByLabelText("Caso"), "NO_LABORABLE_NO_TRABAJADO");
  await usuario.type(screen.getByLabelText("Porcentaje (%)"), "12,5");
  await usuario.type(screen.getByLabelText("Vigente desde"), "01/01/2027");
  await usuario.type(screen.getByLabelText("Motivo"), "Validado por el contador");
  await usuario.click(screen.getByRole("button", { name: "Guardar porcentaje" }));

  const datos = accion.mock.calls[0]![1] as FormData;
  expect(datos.get("caso")).toBe("NO_LABORABLE_NO_TRABAJADO");
  expect(datos.get("porcentaje")).toBe("12,5");
  expect(datos.get("vigencia")).toBe("2027-01-01");
  expect(datos.get("motivo")).toBe("Validado por el contador");
});
