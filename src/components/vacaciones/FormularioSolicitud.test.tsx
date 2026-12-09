import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FormularioSolicitud } from "./FormularioSolicitud";

const saldos = [{ anioPeriodo: 2025, diasPendientes: 17 }];

it("UC-24 · RN-VAC-07: el contador en vivo muestra los días pedidos y los que quedan", async () => {
  render(<FormularioSolicitud empleadoId={7} saldos={saldos} accion={vi.fn().mockResolvedValue({})} />);

  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-07-06" } });
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-07-10" } });

  expect(screen.getByRole("status")).toHaveTextContent("5 días pedidos · quedan 12");
  expect(screen.getByRole("button", { name: "Solicitar vacaciones" })).not.toBeDisabled();
});

it("UC-24: deshabilita el envío si el saldo no alcanza", () => {
  render(<FormularioSolicitud empleadoId={7} saldos={saldos} accion={vi.fn().mockResolvedValue({})} />);

  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-07-06" } });
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-07-30" } });

  expect(screen.getByRole("button", { name: "Solicitar vacaciones" })).toBeDisabled();
  expect(screen.getByText(/El saldo no alcanza/)).toBeInTheDocument();
});
