import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { leerFiltrosIndicadores } from "@/application/indicadores/FiltrosIndicadores";
import { PantallaIndicadores } from "./PantallaIndicadores";

it("UC-36 · RN-KPI-04: conserva los filtros y no muestra importes protegidos en tarjetas, gráficos ni tablas", () => {
  const fila = { grupo: "Operaciones", protegido: true, valores: [2, 999999, 999999, 999999, 999999, 999999, 999999, 999999] };
  const filtros = leerFiltrosIndicadores({ periodo: "trimestre", mes: "2024-02", unidad: "4" }, "2026-12");
  expect(filtros).toMatchObject({ desde: "2024-01-01", hastaExclusivo: "2024-04-01", unidad: 4 });
  render(<PantallaIndicadores filtros={filtros} bloquesExportables={["sueldos"]} datos={{
    opciones: { unidades: [{ id: 4, nombre: "Operaciones" }], categorias: [], formas: [], niveles: [], tipos: [], umbral: 3, umbralRiesgo: 3 },
    bloques: [{ id: "sueldos", resumen: fila, tendencia: [{ ...fila, grupo: "2024-02" }], unidades: [fila] }],
  }} />);
  expect(screen.getByRole("combobox", { name: "Unidad de negocio" })).toHaveValue("4");
  expect(screen.getByRole("link", { name: "Exportar CSV" })).toHaveAttribute(
    "href", "/indicadores/csv?periodo=trimestre&mes=2024-02&unidad=4&bloque=sueldos",
  );
  expect(screen.queryByRole("link", { name: "Disciplina" })).not.toBeInTheDocument();
  expect(screen.getByText(/Grupo demasiado chico/)).toBeInTheDocument();
  for (const tabla of screen.getAllByRole("table")) {
    expect(within(tabla).getAllByText("—")).toHaveLength(7);
  }
  expect(screen.getAllByRole("table")).toHaveLength(2);
  expect(screen.queryByText(/999[., ]?999/)).not.toBeInTheDocument();
});
