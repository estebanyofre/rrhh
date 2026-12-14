import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import SolicitudesVacacionesPage from "./page";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(), consultarVacacionesEmpleado: vi.fn(), consultarSolicitudesRevision: vi.fn(),
  consultarNovedadesInicio: vi.fn(),
}));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, vacaciones: mocks }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const abrir = (searchParams: Record<string, string>) => SolicitudesVacacionesPage({
  searchParams: Promise.resolve(searchParams),
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.consultarSolicitudesRevision.mockResolvedValue([]);
  mocks.consultarNovedadesInicio.mockResolvedValue([]);
});

it("TK-49: sin elegir empleado no dice que no se encontraron saldos", async () => {
  mocks.consultarVacacionesEmpleado.mockResolvedValue(null);

  render(await abrir({}));

  expect(screen.queryByText("No se encontraron los saldos de ese empleado.")).not.toBeInTheDocument();
  expect(screen.getAllByText(/Elegí un empleado para ver sus saldos/).length).toBeGreaterThan(0);
});

it("TK-49: con un empleado elegido y sin saldos, sí lo dice", async () => {
  mocks.consultarVacacionesEmpleado.mockResolvedValue(null);

  render(await abrir({ empleado: "9" }));

  expect(screen.getByText("No se encontraron los saldos de ese empleado.")).toBeInTheDocument();
});
