import { fireEvent, render, screen, within } from "@testing-library/react";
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

it("TK-49: rechazar sin motivo muestra el mensaje de la app, no el aviso nativo del navegador", async () => {
  // El diálogo usa showModal, que jsdom no implementa.
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
  const rechazar = vi.fn(async (_id: string, _estado: object, form: FormData) =>
    String(form.get("motivo") ?? "").trim() ? {} : { error: "Ingresá el motivo del rechazo." });
  render(<ListaRevisionSolicitudes solicitudes={[solicitud]} pestania="pendientes"
    aprobar={vi.fn().mockResolvedValue({})} rechazar={rechazar} />);

  const motivo = screen.getByLabelText("Motivo del rechazo");
  // Sin `required` nativo (aria-required solo se anuncia a tecnologías de asistencia):
  // el envío llega a la app y la respuesta es el mensaje en español.
  expect(motivo).not.toHaveAttribute("required");
  expect((motivo as HTMLInputElement).validity.valid).toBe(true);
  expect(motivo).toHaveAttribute("aria-required", "true");

  fireEvent.click(screen.getAllByRole("button", { name: /Rechazar/ })[0]!);
  fireEvent.click(screen.getByRole("button", { name: "Rechazar solicitud" }));

  expect(rechazar).toHaveBeenCalled();
  expect(await screen.findByRole("alert")).toHaveTextContent("Ingresá el motivo del rechazo.");
});

it("UC-25: fuera de pendientes no ofrece acciones de resolución", () => {
  render(<ListaRevisionSolicitudes solicitudes={[{ ...solicitud, estado: "APROBADA" }]} pestania="aprobadas"
    aprobar={vi.fn().mockResolvedValue({})} rechazar={vi.fn().mockResolvedValue({})} />);

  expect(screen.queryByRole("button", { name: /Aprobar/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Rechazar/ })).not.toBeInTheDocument();
});
