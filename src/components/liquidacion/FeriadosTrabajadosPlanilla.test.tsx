import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { ConfirmacionFeriadoVista } from "@/application/liquidacion/CalendarioFeriados";
import { minutosEfectivosTotales, type TramoEfectivo } from "@/domain/liquidacion/CalendarioFeriados";
import { FeriadosTrabajadosPlanilla } from "./FeriadosTrabajadosPlanilla";

/**
 * TK-68: en el borrador de la planilla se identifican los feriados trabajados
 * ya confirmados (empleado, fecha del feriado y sus minutos), solo como
 * datos de revisión: sin cálculo monetario y sin bloquear el envío.
 */

const confirmacion = (cambios: Partial<ConfirmacionFeriadoVista> = {}): ConfirmacionFeriadoVista => {
  const tramos: readonly TramoEfectivo[] = cambios.tramos ?? [{ desde: 480, hasta: 720 }];
  return {
    confirmacionId: 11,
    empleadoId: 7 as never,
    calendarioId: 3,
    fecha: "2026-12-25",
    tipo: "FERIADO_NACIONAL",
    nombre: "Navidad",
    tramos,
    minutosEfectivos: minutosEfectivosTotales(tramos),
    estado: "CONFIRMADA_CON_TRABAJO",
    motivo: "Turno confirmado",
    confirmadoPor: "usuario-rrhh" as never,
    confirmadoEn: "2026-12-26T12:00:00Z",
    ...cambios,
  };
};

it("TK-68: muestra el empleado, la fecha del feriado y sus minutos confirmados, identificados como revisión sin liquidar", () => {
  render(
    <FeriadosTrabajadosPlanilla
      confirmaciones={[confirmacion({
        tramos: [{ desde: 480, hasta: 720 }, { desde: 780, hasta: 1020 }],
      })]}
      nombresPorEmpleado={new Map([[7, "Pérez, Ana"]])}
    />,
  );
  expect(screen.getByRole("heading", { name: "Feriados trabajados confirmados" })).toBeInTheDocument();
  expect(screen.getByRole("rowheader", { name: "Pérez, Ana" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "25/12/2026" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "Navidad" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "480 min" })).toBeInTheDocument();
  expect(screen.getByText(/se paga según los porcentajes configurados/)).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/todavía no se liquidan/);
  expect(document.body.textContent).not.toMatch(/\$/u);
});

it("TK-68: los minutos son los de cada feriado confirmado, sin sumarlos entre días", () => {
  render(
    <FeriadosTrabajadosPlanilla
      confirmaciones={[
        confirmacion({ confirmacionId: 12, fecha: "2026-12-08", nombre: "Inmaculada", tramos: [{ desde: 480, hasta: 660 }] }),
        confirmacion({ confirmacionId: 11 }),
      ]}
      nombresPorEmpleado={new Map([[7, "Pérez, Ana"]])}
    />,
  );
  expect(screen.getByRole("cell", { name: "240 min" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "180 min" })).toBeInTheDocument();
  expect(screen.queryByRole("cell", { name: "420 min" })).toBeNull();
});

it("TK-68 · RN-LIQ-48: un tramo 22:00–04:00 aporta solo 120 minutos a su feriado ancla; los 240 siguientes no van en esa fila", () => {
  render(
    <FeriadosTrabajadosPlanilla
      confirmaciones={[confirmacion({ tramos: [{ desde: 1320, hasta: 240 }] })]}
      nombresPorEmpleado={new Map([[7, "Pérez, Ana"]])}
    />,
  );
  expect(screen.getByRole("cell", { name: "120 min" })).toBeInTheDocument();
  expect(screen.queryByRole("cell", { name: "360 min" })).toBeNull();
  expect(screen.getAllByRole("row")).toHaveLength(2);
});

it("TK-68 · RN-LIQ-48: un feriado consecutivo muestra los minutos de su propia confirmación", () => {
  render(
    <FeriadosTrabajadosPlanilla
      confirmaciones={[
        confirmacion({ tramos: [{ desde: 1320, hasta: 240 }] }),
        confirmacion({
          confirmacionId: 12, calendarioId: 4, fecha: "2026-12-26", nombre: "Boxing Day",
          tramos: [{ desde: 480, hasta: 720 }],
        }),
      ]}
      nombresPorEmpleado={new Map([[7, "Pérez, Ana"]])}
    />,
  );
  const filas = screen.getAllByRole("row").slice(1).map((fila) => fila.textContent);
  expect(filas).toEqual([
    "Pérez, Ana25/12/2026Navidad120 min",
    "Pérez, Ana26/12/2026Boxing Day240 min",
  ]);
});

it("TK-68: una confirmación sin trabajo no aparece como feriado trabajado", () => {
  render(
    <FeriadosTrabajadosPlanilla
      confirmaciones={[confirmacion({
        tramos: [],
        minutosEfectivos: 0,
        estado: "CONFIRMADA_SIN_TRABAJO",
      })]}
      nombresPorEmpleado={new Map([[7, "Pérez, Ana"]])}
    />,
  );
  expect(screen.getByText("Sin feriados trabajados confirmados en este período.")).toBeInTheDocument();
  expect(screen.queryByRole("rowheader", { name: "Pérez, Ana" })).toBeNull();
});

it("TK-68: un empleado sin línea en la planilla no aparece en el borrador, sin fallback por id", () => {
  render(
    <FeriadosTrabajadosPlanilla
      confirmaciones={[confirmacion()]}
      nombresPorEmpleado={new Map([[9, "Gómez, Luis"]])}
    />,
  );
  expect(screen.getByText("Sin feriados trabajados confirmados en este período.")).toBeInTheDocument();
  expect(screen.queryByText(/Empleado 7/u)).toBeNull();
  expect(document.body.textContent).not.toContain("Pérez, Ana");
});

it("TK-68: las filas salen ordenadas por fecha del feriado y luego por empleado", () => {
  render(
    <FeriadosTrabajadosPlanilla
      confirmaciones={[
        confirmacion({ confirmacionId: 13, empleadoId: 9 as never, fecha: "2026-12-25" }),
        confirmacion({ confirmacionId: 12, fecha: "2026-12-08", nombre: "Inmaculada" }),
        confirmacion({ confirmacionId: 11, fecha: "2026-12-25" }),
      ]}
      nombresPorEmpleado={new Map([[7, "Pérez, Ana"], [9, "Gómez, Luis"]])}
    />,
  );
  const filas = screen.getAllByRole("row").slice(1).map((fila) => fila.textContent);
  expect(filas).toEqual([
    "Pérez, Ana08/12/2026Inmaculada240 min",
    "Gómez, Luis25/12/2026Navidad240 min",
    "Pérez, Ana25/12/2026Navidad240 min",
  ]);
});

it("TK-68: sin confirmaciones trabajadas avisa que no hay ninguna en el período", () => {
  render(<FeriadosTrabajadosPlanilla confirmaciones={[]} nombresPorEmpleado={new Map()} />);
  expect(screen.getByText("Sin feriados trabajados confirmados en este período.")).toBeInTheDocument();
});
