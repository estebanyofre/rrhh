import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { enviarInvitacion } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), invitarUsuario: vi.fn() }));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, identidad: mocks }),
}));

it("UC-02: la acción de Usuarios envía la invitación con la sesión del operador", async () => {
  const operador = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(operador);
  const datos = new FormData();
  datos.set("email", "ana@example.invalid");
  datos.set("nombres", "Ana");
  datos.set("apellido", "Paz");
  datos.set("perfil", "EMPLEADO");
  await expect(enviarInvitacion({}, datos)).resolves.toEqual({ enviada: true });
  expect(mocks.invitarUsuario).toHaveBeenCalledWith(operador, {
    email: "ana@example.invalid", nombres: "Ana", apellido: "Paz", perfil: "EMPLEADO", unidades: [],
  });
  mocks.invitarUsuario.mockClear();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  await expect(enviarInvitacion({}, datos)).resolves.toHaveProperty("error");
  expect(mocks.invitarUsuario).not.toHaveBeenCalled();
});
