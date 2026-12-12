import { describe, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { empresaId } from "@/domain/shared/Ids";
import { crearAceptarInvitacion, crearElegirEmpresa, crearListarMisEmpresas } from "./Membresias";

function registroBase() {
  return {
    misEmpresas: vi.fn(async () => [
      {
        empresaId: empresaId(1),
        nombre: "Demo",
        nombreFantasia: null,
        perfil: "RRHH" as const,
        estado: "ACTIVA",
        empresaActiva: true,
      },
      {
        empresaId: empresaId(2),
        nombre: "Segunda",
        nombreFantasia: null,
        perfil: "EMPLEADO" as const,
        estado: "PENDIENTE",
        empresaActiva: true,
      },
    ]),
    aceptar: vi.fn(async () => undefined),
    rechazar: vi.fn(async () => undefined),
    registrarAcceso: vi.fn(async () => undefined),
  };
}

describe("TK-39 · UC-55: elegir la empresa activa", () => {
  it("exige membresía ACTIVA en una empresa no suspendida y registra el acceso", async () => {
    const registro = registroBase();
    const usuario = unUsuario({ perfil: "RRHH", empresaId: null });
    await crearElegirEmpresa(registro)(usuario, empresaId(1));
    expect(registro.registrarAcceso).toHaveBeenCalledWith(usuario.id, empresaId(1));

    await expect(crearElegirEmpresa(registro)(usuario, empresaId(2)))
      .rejects.toMatchObject({ codigo: "AUT-SIN-MEMBRESIA" });
    await expect(crearElegirEmpresa(registro)(usuario, empresaId(99)))
      .rejects.toMatchObject({ codigo: "AUT-SIN-MEMBRESIA" });
  });

  it("lista también las invitaciones pendientes para la página de elección", async () => {
    const registro = registroBase();
    const usuario = unUsuario({ perfil: "RRHH", empresaId: null });
    const vista = await crearListarMisEmpresas(registro)(usuario);
    expect(vista.map((m) => m.estado)).toEqual(["ACTIVA", "PENDIENTE"]);
  });
});

describe("TK-39 · UC-58: aceptar una invitación", () => {
  it("acepta con el usuario de la sesión, sin empresa activa previa", async () => {
    const registro = registroBase();
    const usuario = unUsuario({ perfil: "RRHH", empresaId: null });
    await crearAceptarInvitacion(registro)(usuario, empresaId(2));
    expect(registro.aceptar).toHaveBeenCalledWith(usuario.id, empresaId(2));
  });
});
