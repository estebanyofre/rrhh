import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { DiaCalendarioVista } from "@/application/liquidacion/CalendarioFeriados";
import {
  ConfirmacionMasivaFeriados,
  type EstadoConfirmacionMasiva,
} from "./ConfirmacionMasivaFeriados";

/**
 * TK-103 · UC-76 masiva: por día del calendario se selecciona una lista de
 * empleados (con «Seleccionar todos»), se pide motivo y se puede reemplazar;
 * el resultado informa confirmados y salteados.
 */

const dias: readonly DiaCalendarioVista[] = [
  { id: 3, fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL", pagaSiNoTrabaja: false },
  { id: 4, fecha: "2026-12-24", nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: true },
];

const empleados = [
  { id: "7", legajo: "123", apellido: "Pérez", nombres: "Ana" },
  { id: "8", legajo: "124", apellido: "Gómez", nombres: "Luis" },
];

function preparar(
  accionMasiva?: (estado: EstadoConfirmacionMasiva, datos: FormData) => Promise<EstadoConfirmacionMasiva>,
) {
  const accion = vi.fn(
    accionMasiva ?? (async (): Promise<EstadoConfirmacionMasiva> => ({})),
  );
  render(
    <ConfirmacionMasivaFeriados dias={dias} empleados={empleados} accionMasiva={accion} />,
  );
  return { accionMasiva: accion };
}

it("TK-103 · UC-76: seleccionar todos marca cada empleado y el envío lleva día, lista, motivo y reemplazar", async () => {
  const usuario = userEvent.setup();
  const { accionMasiva } = preparar();

  await usuario.click(screen.getByLabelText("Seleccionar todos"));
  expect(screen.getByLabelText(/Pérez, Ana/)).toBeChecked();
  expect(screen.getByLabelText(/Gómez, Luis/)).toBeChecked();

  await usuario.selectOptions(screen.getByLabelText("Día especial"), "4");
  await usuario.type(screen.getByLabelText("Motivo de la confirmación"), "Jornada programada");
  await usuario.click(screen.getByLabelText(/Reemplazar confirmaciones existentes/));
  await usuario.click(screen.getByRole("button", { name: "Confirmar jornada programada" }));

  const datos = accionMasiva.mock.calls[0]![1] as FormData;
  expect(datos.get("calendarioId")).toBe("4");
  expect(datos.getAll("empleadoIds")).toEqual(["7", "8"]);
  expect(datos.get("motivo")).toBe("Jornada programada");
  expect(datos.get("reemplazar")).toBe("1");
});

it("TK-103 · UC-76: desmarcar un empleado lo excluye del envío", async () => {
  const usuario = userEvent.setup();
  const { accionMasiva } = preparar();

  await usuario.click(screen.getByLabelText(/Pérez, Ana/));
  await usuario.selectOptions(screen.getByLabelText("Día especial"), "3");
  await usuario.type(screen.getByLabelText("Motivo de la confirmación"), "Turno");
  await usuario.click(screen.getByRole("button", { name: "Confirmar jornada programada" }));

  const datos = accionMasiva.mock.calls[0]![1] as FormData;
  expect(datos.getAll("empleadoIds")).toEqual(["7"]);
  expect(datos.get("reemplazar")).toBeNull();
});

it("TK-103 · UC-76: el resultado muestra confirmados y los dos tipos de salteados", async () => {
  const usuario = userEvent.setup();
  render(
    <ConfirmacionMasivaFeriados
      dias={dias}
      empleados={[...empleados, { id: "9", legajo: "125", apellido: "Ruiz", nombres: "Mara" }]}
      accionMasiva={vi.fn(async (): Promise<EstadoConfirmacionMasiva> => ({
        resultado: { confirmadas: [7], sinJornada: [8], yaConfirmadas: [9] },
      }))}
    />,
  );

  await usuario.click(screen.getByLabelText("Seleccionar todos"));
  await usuario.selectOptions(screen.getByLabelText("Día especial"), "3");
  await usuario.type(screen.getByLabelText("Motivo de la confirmación"), "Turno");
  await usuario.click(screen.getByRole("button", { name: "Confirmar jornada programada" }));

  expect(await screen.findByText(/Confirmados: 1 \(Pérez, Ana\)/)).toBeInTheDocument();
  expect(screen.getByText(/Salteados sin jornada programada: 1 \(Gómez, Luis\)/)).toBeInTheDocument();
  expect(screen.getByText(/Salteados por ya confirmados: 1 \(Ruiz, Mara\)/)).toBeInTheDocument();
});

it("TK-103 · UC-76: sin día o sin empleados el botón queda deshabilitado", () => {
  preparar();
  const boton = screen.getByRole("button", { name: "Confirmar jornada programada" });
  expect(boton).toBeDisabled();
});
