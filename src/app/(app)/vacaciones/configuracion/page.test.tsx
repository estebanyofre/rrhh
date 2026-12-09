import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import ConfiguracionVacacionesPage from "./page";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), consultarEscala: vi.fn(), consultarSaldos: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, vacaciones: mocks }) }));

it("UC-23: muestra los saldos del período elegido con el permiso de RRHH", async () => {
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  mocks.consultarEscala.mockResolvedValue({
    empresa: 1,
    escala: [{ aniosDesde: 0, aniosHasta: 4, dias: 14 }, { aniosDesde: 5, aniosHasta: null, dias: 21 }],
  });
  mocks.consultarSaldos.mockResolvedValue([{
    empleadoId: 1, legajo: "001", apellido: "Paz", nombres: "Ana", anioPeriodo: 2025,
    diasCorresponden: 21, aniosAntiguedad: 6, diasTrabajados: 365,
    diasUsados: 4, diasPendientes: 17, calculadoEn: "2026-01-02T00:00:00.000Z",
  }]);

  render(await ConfiguracionVacacionesPage({ searchParams: Promise.resolve({ periodo: "2025" }) }));

  expect(mocks.consultarSaldos).toHaveBeenCalledWith(rrhh, 2025);
  expect(screen.getByRole("combobox", { name: "Período" })).toHaveValue("2025");
  const tabla = screen.getByRole("table", { name: "Saldos de vacaciones del período 2025" });
  expect(within(tabla).getByText(/Paz, Ana/)).toBeInTheDocument();
  expect(within(tabla).getByRole("progressbar", { name: "Días usados por Paz, Ana en 2025" }))
    .toHaveAttribute("aria-valuenow", "4");
  expect(screen.getByRole("textbox", { name: "Tramos de antigüedad" })).toHaveValue("0,4,14\n5,,21");
});

it("UC-23 · RN-AUT-03: no muestra saldos a quien no administra vacaciones", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ permisos: [] }));
  render(await ConfiguracionVacacionesPage({ searchParams: Promise.resolve({}) }));

  expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
  expect(mocks.consultarSaldos).not.toHaveBeenCalled();
});
