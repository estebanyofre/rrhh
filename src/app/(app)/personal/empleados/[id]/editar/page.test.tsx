import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import EditarEmpleadoPage from "./page";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), datosEditablesEmpleado: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("No encontrado"); } }));

const datos = {
  nombres: "Ana", apellido: "Paz", dni: "12345678",
} as const;

beforeEach(() => vi.resetAllMocks());

it("UC-07 · UC-41: la edición enlaza la configuración del horario del legajo", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.datosEditablesEmpleado.mockResolvedValue(datos);
  render(await EditarEmpleadoPage({ params: Promise.resolve({ id: "7" }), searchParams: Promise.resolve({}) }));
  const enlace = screen.getByRole("link", { name: /configurar el horario/ });
  expect(enlace).toHaveAttribute("href", "/personal/empleados/7/horario");
});

it("UC-07 · RN-AUT-03: sin permiso de escritura no se abre la edición", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  render(await EditarEmpleadoPage({ params: Promise.resolve({ id: "7" }), searchParams: Promise.resolve({}) }));
  expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
  expect(mocks.datosEditablesEmpleado).not.toHaveBeenCalled();
});
