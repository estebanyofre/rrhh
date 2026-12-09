import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ListaRevisionSolicitudes } from "./ListaRevisionSolicitudes";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const solicitud = {
  id: 5, empleadoId: 9, legajo: "009", apellido: "Paz", nombres: "Ana", unidad: "Depósito",
  anioPeriodo: 2025, desde: "2027-01-04", hasta: "2027-01-08", dias: 5,
  estado: "SOLICITADA", comentario: "Inicio de año", motivoRechazo: null,
};

it("UC-25: en pendientes muestra Aprobar y Rechazar para cada solicitud", () => {
  render(<ListaRevisionSolicitudes solicitudes={[solicitud]} pestania="pendientes"
    aprobar={vi.fn().mockResolvedValue({})} rechazar={vi.fn().mockResolvedValue({})} />);

  const tabla = screen.getByRole("table", { name: "Solicitudes de vacaciones en revisión" });
  expect(within(tabla).getAllByText(/Paz, Ana/).length).toBeGreaterThan(0);
  expect(within(tabla).getAllByRole("button", { name: /Aprobar/ }).length).toBeGreaterThan(0);
  expect(within(tabla).getAllByRole("button", { name: /Rechazar/ }).length).toBeGreaterThan(0);
});

it("UC-25: fuera de pendientes no ofrece acciones de resolución", () => {
  render(<ListaRevisionSolicitudes solicitudes={[{ ...solicitud, estado: "APROBADA" }]} pestania="aprobadas"
    aprobar={vi.fn().mockResolvedValue({})} rechazar={vi.fn().mockResolvedValue({})} />);

  expect(screen.queryByRole("button", { name: /Aprobar/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Rechazar/ })).not.toBeInTheDocument();
});
