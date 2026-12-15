import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { DetalleHorasEmpleado } from "@/application/liquidacion/HorasTrabajadas";
import { HorasPeriodo } from "./HorasPeriodo";

/**
 * TK-103 (ronda 2) · RN-LIQ-27: en una fecha del calendario de la empresa la
 * propuesta no paga la jornada normal y el detalle por fecha muestra el
 * motivo nuevo de días especiales en la columna Notas.
 */

vi.mock("@/components/personal/BuscadorEmpleado", () => ({
  BuscadorEmpleado: ({ alElegir }: { alElegir: (opcion: { id: string } | null) => void }) => (
    <button type="button" onClick={() => alElegir({ id: "7" })}>
      Elegir empleado de prueba
    </button>
  ),
}));
vi.mock("./FormularioIncidenciaPresentismo", () => ({
  FormularioIncidenciaPresentismo: () => null,
}));

const detalle = {
  empleadoId: 7,
  legajo: "123",
  nombreCompleto: "Pérez, Ana",
  categoria: "Operario (hora)",
  modalidad: "HORARIA",
  propuesta: null,
  guardado: null,
  estado: "PENDIENTE",
  desfasado: false,
  pagadaCongelada: false,
  importeAdicionalesCentavos: null,
  horasExtra: { estado: "SIN_DETALLE", motivo: "SIN_HORARIO" },
  jornadaNocturna: {
    estado: "SIN_HORARIO", esEstimacion: true, programada: null, efectiva: null,
    franjasAplicadas: [], feriadosNacionales: [],
  },
  fechas: [
    {
      fecha: "2026-12-25", programados: 480, pagables: 0, motivoNoPagable: "FERIADO: se paga aparte",
      enVacaciones: false, esFeriado: true, adicionales: 0, propuesta: 0,
      minutosExtra: 0, minutosNocturnosEfectivos: 0, tipoJornadaNocturnaEfectiva: null,
    },
    {
      fecha: "2026-12-24", programados: 480, pagables: 0,
      motivoNoPagable: "DÍA NO LABORABLE sin trabajo confirmado",
      enVacaciones: false, esFeriado: false, adicionales: 0, propuesta: 0,
      minutosExtra: 0, minutosNocturnosEfectivos: 0, tipoJornadaNocturnaEfectiva: null,
    },
  ],
} as unknown as DetalleHorasEmpleado;

it("TK-103 · RN-LIQ-27: el detalle por fecha muestra el motivoNoPagable de los días del calendario", async () => {
  const usuario = userEvent.setup();
  render(
    <HorasPeriodo
      accion={async () => ({})}
      consultarDetalle={async () => detalle}
    />,
  );

  await usuario.click(screen.getByRole("button", { name: "Elegir empleado de prueba" }));

  expect(await screen.findByText("FERIADO: se paga aparte")).toBeInTheDocument();
  expect(screen.getByText("DÍA NO LABORABLE sin trabajo confirmado")).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "25/12/2026" })).toBeInTheDocument();
});
