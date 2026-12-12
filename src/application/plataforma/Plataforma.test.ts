import { describe, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { empresaId, idDe, uuidDe } from "@/domain/shared/Ids";
import {
  crearCambiarActivaEmpresa,
  crearCrearEmpresaPlataforma,
  crearListarPlataforma,
} from "./Plataforma";

const superAdmin = unUsuario({ esSuperAdmin: true });
const adminEmpresa = unUsuario({ perfil: "ADMIN" });

function registroBase() {
  return {
    listar: vi.fn(async () => [
      {
        id: empresaId(1),
        nombre: "Demo",
        activa: true,
        usuariosActivos: 5,
        empleados: 12,
        ultimoAcceso: "2026-12-01T10:00:00.000Z",
        primerAdmin: "ACTIVA",
        primerAdminUsuario: uuidDe<"Usuario">("00000000-0000-4000-8000-000000000101"),
        primerAdminEmail: "admin@x.local",
      },
    ]),
    crearEmpresa: vi.fn(async () => empresaId(7)),
    invitarPrimerAdminExistente: vi.fn(async () => false),
    registrarPrimerAdmin: vi.fn(async () => undefined),
    cambiarActiva: vi.fn(async () => undefined),
    cancelarInvitacionPendiente: vi.fn(async () => undefined),
  };
}

describe("TK-39 · UC-57: estadísticas de plataforma solo para el super admin", () => {
  it("un ADMIN de empresa no lista la plataforma", async () => {
    const registro = registroBase();
    await expect(crearListarPlataforma(registro)(adminEmpresa)).rejects.toMatchObject({
      codigo: "AUT-SIN-PERMISO",
    });
    expect(registro.listar).not.toHaveBeenCalled();
  });

  it("el super admin ve los agregados por empresa y los totales", async () => {
    const vista = await crearListarPlataforma(registroBase())(superAdmin);
    expect(vista.empresas).toHaveLength(1);
    expect(vista.totales).toEqual({ empresas: 1, activas: 1, membresiasActivas: 5, empleados: 12 });
  });
});

describe("TK-39 · UC-53: el super admin crea la empresa y su primer administrador", () => {
  const datos = { nombre: "Nueva", email: "admin@x.local", nombres: "Ana", apellido: "Paz" };

  it("con correo nuevo lo invita por Auth y registra su membresía ADMIN", async () => {
    const registro = registroBase();
    const invitar = vi.fn(async () => ({ id: uuidDe<"Usuario">("00000000-0000-4000-8000-000000000201"), enlace: undefined }));
    const eliminarInvitacion = vi.fn(async () => undefined);
    const resultado = await crearCrearEmpresaPlataforma({ invitar, eliminarInvitacion }, registro)(superAdmin, datos);
    expect(resultado).toEqual({ empresaId: empresaId(7), primerAdmin: "invitado" });
    expect(registro.invitarPrimerAdminExistente).toHaveBeenCalledWith(superAdmin, empresaId(7), "admin@x.local");
    expect(registro.registrarPrimerAdmin).toHaveBeenCalledWith(
      superAdmin, empresaId(7), uuidDe<"Usuario">("00000000-0000-4000-8000-000000000201"),
      { email: "admin@x.local", nombres: "Ana", apellido: "Paz" },
    );
  });

  it("con correo existente no pasa por Auth: queda pendiente de aceptación", async () => {
    const registro = registroBase();
    registro.invitarPrimerAdminExistente.mockResolvedValue(true);
    const invitar = vi.fn(async () => { throw new Error("no debería llamar a Auth"); });
    const resultado = await crearCrearEmpresaPlataforma(
      { invitar, eliminarInvitacion: vi.fn(async () => undefined) }, registro)(superAdmin, datos);
    expect(resultado.primerAdmin).toBe("pendiente");
    expect(invitar).not.toHaveBeenCalled();
    expect(registro.registrarPrimerAdmin).not.toHaveBeenCalled();
  });

  it("revierte la invitación de Auth si el registro es rechazado", async () => {
    const registro = registroBase();
    const id = uuidDe<"Usuario">("00000000-0000-4000-8000-000000000202");
    registro.registrarPrimerAdmin.mockRejectedValue(new Error("rechazado"));
    const eliminarInvitacion = vi.fn(async () => undefined);
    const { DomainError } = await import("@/domain/shared/DomainError");
    registro.registrarPrimerAdmin.mockRejectedValue(new DomainError("USR-EMAIL-DUPLICADO"));
    await expect(crearCrearEmpresaPlataforma(
      { invitar: async () => ({ id, enlace: undefined }), eliminarInvitacion }, registro)(superAdmin, datos))
      .rejects.toMatchObject({ codigo: "USR-EMAIL-DUPLICADO" });
    expect(eliminarInvitacion).toHaveBeenCalledWith(id);
  });

  it("exige nombre y un ADMIN de empresa no crea empresas", async () => {
    const registro = registroBase();
    const auth = { invitar: vi.fn(), eliminarInvitacion: vi.fn(async () => undefined) };
    await expect(crearCrearEmpresaPlataforma(auth, registro)(superAdmin, { ...datos, nombre: "  " }))
      .rejects.toMatchObject({ codigo: "PLT-NOMBRE-VACIO" });
    await expect(crearCrearEmpresaPlataforma(auth, registro)(adminEmpresa, datos))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(registro.crearEmpresa).not.toHaveBeenCalled();
  });
});

describe("TK-39 · UC-56: suspender y reactivar empresas", () => {
  it("delega en el registro con la empresa indicada", async () => {
    const registro = registroBase();
    await crearCambiarActivaEmpresa(registro)(superAdmin, empresaId(7), false);
    expect(registro.cambiarActiva).toHaveBeenCalledWith(superAdmin, empresaId(7), false);
    await expect(crearCambiarActivaEmpresa(registro)(adminEmpresa, idDe<"Empresa">(7), true))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  });
});
