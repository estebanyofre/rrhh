import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { CalendarioVacaciones } from "./CalendarioVacaciones";

const dias = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-11"];
const solicitudes = [
  { id: 1, empleadoId: 9, legajo: "009", apellido: "Paz", nombres: "Ana", desde: "2027-01-04", hasta: "2027-01-08", dias: 5, estado: "APROBADA", anioPeriodo: 2026 },
  { id: 2, empleadoId: 10, legajo: "010", apellido: "Ríos", nombres: "Bruno", desde: "2027-01-06", hasta: "2027-01-07", dias: 2, estado: "APROBADA", anioPeriodo: 2026 },
  { id: 3, empleadoId: 9, legajo: "009", apellido: "Paz", nombres: "Ana", desde: "2027-01-11", hasta: "2027-01-11", dias: 1, estado: "SOLICITADA", anioPeriodo: 2026 },
];
const ausenciasPorDia = dias.map((fecha) => ({ fecha, cantidad: fecha === "2027-01-06" || fecha === "2027-01-07" ? 2 : fecha === "2027-01-11" ? 0 : 1 }));

it("UC-27: muestra una fila por empleado y la franja de ausentes por día", () => {
  render(<CalendarioVacaciones dias={dias} solicitudes={solicitudes} ausenciasPorDia={ausenciasPorDia} />);

  const tabla = screen.getByRole("table");
  expect(within(tabla).getAllByText(/Paz, Ana/).length).toBeGreaterThan(0);
  expect(within(tabla).getAllByText(/Ríos, Bruno/).length).toBeGreaterThan(0);
  expect(screen.getByLabelText("2 ausentes el 2027-01-06")).toHaveTextContent("2");
  expect(screen.getByLabelText("0 ausentes el 2027-01-11")).toHaveTextContent("0");
});

it("UC-27: muestra un estado vacío sin solicitudes en el mes", () => {
  render(<CalendarioVacaciones dias={dias} solicitudes={[]} ausenciasPorDia={[]} />);

  expect(screen.getByText("Sin vacaciones en este mes")).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
