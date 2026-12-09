import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SaldoVacacionesVista } from "@/application/vacaciones/ConsultarSaldosVacaciones";
import { ListaSaldos } from "./ListaSaldos";

const saldos: SaldoVacacionesVista[] = [
  {
    empleadoId: 1, legajo: "001", apellido: "Paz", nombres: "Ana", anioPeriodo: 2025,
    diasCorresponden: 21, aniosAntiguedad: 6, diasTrabajados: 365,
    diasUsados: 4, diasPendientes: 17, calculadoEn: "2026-01-02T00:00:00.000Z",
  },
  {
    empleadoId: 2, legajo: "002", apellido: "Ríos", nombres: "Bruno", anioPeriodo: 2025,
    diasCorresponden: 9, aniosAntiguedad: 0, diasTrabajados: 184,
    diasUsados: 0, diasPendientes: 9, calculadoEn: "2026-01-02T00:00:00.000Z",
  },
];

describe("saldos de vacaciones", () => {
  it("UC-23: muestra días correspondientes, usados y pendientes con su barra de progreso", () => {
    render(<ListaSaldos saldos={saldos} periodo={2025} />);

    const tabla = screen.getByRole("table", { name: "Saldos de vacaciones del período 2025" });
    expect(within(tabla).getByText(/Paz, Ana/)).toBeInTheDocument();
    expect(within(tabla).getByText("21")).toBeInTheDocument();
    expect(within(tabla).getByText("17")).toBeInTheDocument();
    expect(within(tabla).getByRole("progressbar", { name: "Días usados por Paz, Ana en 2025" }))
      .toHaveAttribute("aria-valuenow", "4");
    expect(within(tabla).getByRole("progressbar", { name: "Días usados por Ríos, Bruno en 2025" }))
      .toHaveAttribute("aria-valuenow", "0");
  });

  it("UC-23: muestra un estado vacío cuando todavía no se calcularon saldos", () => {
    render(<ListaSaldos saldos={[]} periodo={2025} />);

    expect(screen.getByText("Todavía no hay saldos calculados")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
