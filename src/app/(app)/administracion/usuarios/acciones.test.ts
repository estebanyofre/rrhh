import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { enviarInvitacion, generarEnlaceRecuperacion } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), invitarUsuario: vi.fn(), generarEnlaceRecuperacion: vi.fn() }));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, identidad: mocks }),
}));

it("UC-02: la acción de Usuarios envía la invitación con la sesión del operador", async () => {
  const operador = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(operador);
  mocks.invitarUsuario.mockResolvedValue({
    id: "d3109db6-04f0-481f-be69-4d519699b335",
    enlace: "https://app.example/auth/aceptar?token_hash=tok123&type=invite",
  });
  const datos = new FormData();
  datos.set("enviarCorreo", "si");
  datos.set("email", "ana@example.invalid");
  datos.set("nombres", "Ana");
  datos.set("apellido", "Paz");
  datos.set("perfil", "EMPLEADO");
  await expect(enviarInvitacion({}, datos)).resolves.toEqual({
    enviada: true, enlace: "https://app.example/auth/aceptar?token_hash=tok123&type=invite",
  });
  expect(mocks.invitarUsuario).toHaveBeenCalledWith(operador, {
    email: "ana@example.invalid", nombres: "Ana", apellido: "Paz", perfil: "EMPLEADO", unidades: [], enviarCorreo: true,
  });
  mocks.invitarUsuario.mockClear();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  await expect(enviarInvitacion({}, datos)).resolves.toHaveProperty("error");
  expect(mocks.invitarUsuario).not.toHaveBeenCalled();
});

it("UC-60: la acción de Usuarios genera el enlace con la sesión del operador y el id de la fila", async () => {
  const operador = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(operador);
  const enlace = "https://app.example/auth/aceptar?token_hash=tok123&type=recovery";
  mocks.generarEnlaceRecuperacion.mockResolvedValue(enlace);
  const datos = new FormData();
  datos.set("usuario", "00000000-0000-4000-8000-000000000201");
  await expect(generarEnlaceRecuperacion({}, datos)).resolves.toEqual({ enlace });
  expect(mocks.generarEnlaceRecuperacion).toHaveBeenCalledWith(
    operador, expect.objectContaining({}),
  );
  expect(String(mocks.generarEnlaceRecuperacion.mock.calls[0]?.[1])).toBe("00000000-0000-4000-8000-000000000201");
});

it("UC-60 · RN-AUT-04: si el usuario ya no es miembro, no se genera ningún enlace", async () => {
  const { DomainError } = await import("@/domain/shared/DomainError");
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.generarEnlaceRecuperacion.mockRejectedValue(new DomainError("USR-NO-MIEMBRO"));
  const datos = new FormData();
  datos.set("usuario", "00000000-0000-4000-8000-000000000201");
  await expect(generarEnlaceRecuperacion({}, datos)).resolves.toEqual({
    error: "Ese usuario ya no está disponible en esta empresa.",
  });
});
