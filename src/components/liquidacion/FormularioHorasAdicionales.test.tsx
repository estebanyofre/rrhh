import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import {
  FormularioHorasAdicionales,
  type CargasHorasAdicionalesVista,
  type EstadoHorasAdicionales,
} from "./FormularioHorasAdicionales";

const empleados = [{ id: "7", legajo: "0007", apellido: "Gomez", nombres: "Ana" }];

const sinCargas: CargasHorasAdicionalesVista = {
  legajo: "0007",
  nombreCompleto: "Ana Gomez",
  cargas: [],
};

const conCargaNueva: CargasHorasAdicionalesVista = {
  legajo: "0007",
  nombreCompleto: "Ana Gomez",
  cargas: [
    { fecha: "2026-12-15", modo: "MINUTOS", minutos: 120, tramo: null, motivo: "Cobertura de ausencia" },
  ],
};

const conDosCargas: CargasHorasAdicionalesVista = {
  legajo: "0007",
  nombreCompleto: "Ana Gomez",
  cargas: [
    { fecha: "2026-12-15", modo: "MINUTOS", minutos: 120, tramo: null, motivo: "Cobertura de ausencia" },
    { fecha: "2026-12-16", modo: "MINUTOS", minutos: 90, tramo: null, motivo: "Apoyo en el cierre" },
  ],
};

it("UC-42: tras guardar, la lista del legajo muestra la fila nueva sin reseleccionar al empleado", async () => {
  const usuario = userEvent.setup();
  const consultar = vi.fn<(empleado: number) => Promise<CargasHorasAdicionalesVista | null>>()
    .mockResolvedValueOnce(sinCargas)
    .mockResolvedValueOnce(conCargaNueva)
    .mockResolvedValueOnce(conDosCargas);
  // Objeto nuevo por llamada, como la deserialización de la respuesta del servidor cada vez.
  const accion = vi.fn<(estado: EstadoHorasAdicionales, datos: FormData) => Promise<EstadoHorasAdicionales>>()
    .mockImplementation(async () => ({ guardado: true, empleado: 7 }));
  render(<FormularioHorasAdicionales accion={accion} consultar={consultar} empleados={empleados} />);

  await usuario.selectOptions(screen.getByLabelText("Empleado"), "7");
  expect(await screen.findByText("No hay horas adicionales cargadas.")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-15" } });
  fireEvent.change(screen.getByLabelText(/Minutos adicionales/), { target: { value: "120" } });
  fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Cobertura de ausencia" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar carga" }));

  await waitFor(() => expect(accion).toHaveBeenCalledOnce());
  expect(await screen.findByText(/120 minutos · Cobertura de ausencia/)).toBeInTheDocument();
  expect(consultar).toHaveBeenCalledWith(7);
  expect(consultar.mock.calls.length).toBeGreaterThanOrEqual(2);

  // Un segundo guardado del mismo legajo también refresca la lista, aunque
  // el estado guardado/empleado no cambien de valor entre guardados.
  fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-16" } });
  fireEvent.change(screen.getByLabelText(/Minutos adicionales/), { target: { value: "90" } });
  fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Apoyo en el cierre" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar carga" }));

  await waitFor(() => expect(accion).toHaveBeenCalledTimes(2));
  expect(await screen.findByText(/90 minutos · Apoyo en el cierre/)).toBeInTheDocument();
});
