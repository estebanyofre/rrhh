import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import HorasAdicionalesPage from "./page";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), listarEmpleados: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));

it("TK-49: la pantalla no muestra jerga interna (M2.3/M4)", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.listarEmpleados.mockResolvedValue([]);

  render(await HorasAdicionalesPage());

  expect(screen.getByRole("heading", { name: "Horas adicionales" })).toBeInTheDocument();
  expect(screen.getByText(/Sin efecto en el sueldo/)).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/M2\.3|\(M4\)/);
});
