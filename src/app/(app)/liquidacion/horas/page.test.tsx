import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import HorasPage from "./page";

/**
 * TK-68 · UC-75/76: desde Horas trabajadas se enlaza el calendario de
 * feriados, pero solo quien puede administrarlo ve el enlace.
 */

const mocks = vi.hoisted(() => ({ actual: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks }) }));
vi.mock("@/components/liquidacion/HorasPeriodo", () => ({ HorasPeriodo: () => null }));
vi.mock("./acciones", () => ({ detalleHoras: vi.fn(), guardarHoras: vi.fn() }));
vi.mock("./acciones-incidencia", () => ({ registrarIncidencia: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
});

it("TK-68: RRHH ve el enlace al calendario de feriados desde Horas trabajadas", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  render(await HorasPage());
  expect(screen.getByRole("link", { name: /Calendario de feriados/ }))
    .toHaveAttribute("href", "/liquidacion/feriados");
});

it("TK-68: un jefe de unidad con horas:cargar pero sin feriados:administrar no ve el enlace", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD" }));
  render(await HorasPage());
  expect(screen.queryByRole("link", { name: /Calendario de feriados/ })).toBeNull();
  expect(screen.getByRole("heading", { name: "Horas trabajadas" })).toBeInTheDocument();
});
