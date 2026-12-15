import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import FeriadosPage from "./page";

/**
 * TK-68 · UC-75/76: la pantalla del calendario exige `feriados:administrar`
 * en el servidor antes de leer días o empleados, y consulta el rango pedido.
 */

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  consultarCalendario: vi.fn(),
  listarEmpleados: vi.fn(),
}));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, liquidacion: mocks, personal: mocks }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("No encontrado"); } }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.consultarCalendario.mockResolvedValue([
    { id: 3, fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL", pagaSiNoTrabaja: false },
  ]);
  mocks.listarEmpleados.mockResolvedValue([
    { id: "7", legajo: "123", apellido: "Pérez", nombres: "Ana" },
  ]);
});

const abrir = (searchParams: Record<string, string> = {}) =>
  FeriadosPage({ searchParams: Promise.resolve(searchParams) } as Parameters<typeof FeriadosPage>[0]);

it("TK-103 · UC-75/76/101/102: RRHH ve feriados y no laborables, el aviso de cálculo al generar y el enlace a porcentajes", async () => {
  render(await abrir());
  expect(screen.getByRole("heading", { name: "Feriados y días no laborables" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "25/12/2026" })).toBeInTheDocument();
  expect(screen.getAllByText(/Al generar la planilla, el pago se calcula/).length).toBeGreaterThan(0);
  expect(document.body.textContent).not.toMatch(/todavía no se calcula automáticamente/);
  expect(screen.getByRole("link", { name: "configurar los porcentajes de pago" }))
    .toHaveAttribute("href", "/liquidacion/conceptos#porcentajes-dias-especiales");
  expect(screen.getByRole("heading", { name: "Confirmación masiva de la jornada programada" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Importar feriados del año" })).toBeInTheDocument();
  expect(mocks.consultarCalendario).toHaveBeenCalledWith(
    expect.anything(),
    expect.stringMatching(/^\d{4}-01-01$/),
    expect.stringMatching(/^\d{4}-12-31$/),
  );
  expect(mocks.listarEmpleados).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("link", { name: "Volver a Horas trabajadas" }))
    .toHaveAttribute("href", "/liquidacion/horas");
});

it("TK-68 · UC-75: el rango desde/hasta de la URL se consulta tal cual", async () => {
  render(await abrir({ desde: "01/12/2026", hasta: "31/12/2026" }));
  expect(mocks.consultarCalendario).toHaveBeenCalledWith(expect.anything(), "2026-12-01", "2026-12-31");
});

it("TK-68 · UC-75: el filtro de rango usa controles de texto DD/MM/AAAA y sigue siendo GET", async () => {
  render(await abrir({ desde: "01/12/2026", hasta: "31/12/2026" }));

  const desde = screen.getByLabelText("Desde") as HTMLInputElement;
  const hasta = screen.getByLabelText("Hasta") as HTMLInputElement;
  expect(desde.type).toBe("text");
  expect(hasta.type).toBe("text");
  expect(desde).toHaveValue("01/12/2026");
  expect(hasta).toHaveValue("31/12/2026");
  expect(desde.placeholder).toBe("DD/MM/AAAA");
  expect(desde.closest("form")?.method).toBe("get");
  expect(document.querySelector('input[name="desde"]')).toHaveValue("2026-12-01");
  expect(document.querySelector('input[name="hasta"]')).toHaveValue("2026-12-31");
});

it("TK-68 · UC-75: un rango invertido no consulta y avisa", async () => {
  render(await abrir({ desde: "2026-12-31", hasta: "2026-12-01" }));
  expect(screen.getByText(/Revisá las fechas/)).toBeInTheDocument();
  expect(mocks.consultarCalendario).not.toHaveBeenCalled();
});

it("TK-68 · RN-AUT-03: sin feriados:administrar muestra Sin permiso y no consulta nada", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD" }));
  render(await abrir());
  expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
  expect(mocks.consultarCalendario).not.toHaveBeenCalled();
  expect(mocks.listarEmpleados).not.toHaveBeenCalled();
});
