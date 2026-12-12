import { describe, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { empresaId, idDe, uuidDe } from "@/domain/shared/Ids";
import {
  crearCambiarEstadoMembresia,
  crearEditarNombreUsuario,
  crearGenerarRecuperacionPlataforma,
  crearListarUnidadesEmpresa,
  crearListarUsuariosPlataforma,
  crearModificarMembresia,
  type RegistroUsuariosPlataforma,
} from "./UsuariosPlataforma";
import { crearCancelarInvitacionPlataforma } from "./Plataforma";

const superAdmin = unUsuario({ esSuperAdmin: true });
const adminEmpresa = unUsuario({ perfil: "ADMIN" });
const objetivo = uuidDe<"Usuario">("00000000-0000-4000-8000-000000000201");
const empresa = empresaId(3);

function registroBase() {
  return {
    listar: vi.fn(async () => [
      {
        id: objetivo,
        nombre: "Ana Paz",
        nombres: "Ana",
        apellido: "Paz",
        email: "ana@rrhh.local",
        empresaId: empresa,
        empresaNombre: "Demo",
        perfil: "JEFE_UNIDAD" as const,
        unidades: ["Ventas"],
        unidadesIds: [idDe<"UnidadNegocio">(5)],
        activo: true,
        estado: "ACTIVA",
        ultimoAcceso: "2026-12-01T10:00:00.000Z",
      },
    ]),
    listarUnidades: vi.fn(async () => [{ id: 1, codigo: "VTA", nombre: "Ventas", activa: true }]),
    cambiarEstado: vi.fn(async () => undefined),
    modificarPerfilYAlcance: vi.fn(async () => undefined),
    editarNombre: vi.fn(async () => undefined),
    correoParaRecuperacion: vi.fn(async (): Promise<string | null> => "ana@rrhh.local"),
  } satisfies RegistroUsuariosPlataforma extends never ? never : Record<string, unknown>;
}

describe("TK-43 · UC-61 / RN-AUT-11: listar usuarios de plataforma solo para el super admin", () => {
  it("un ADMIN de empresa no lista usuarios de plataforma y no se lee nada", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    const listar = crearListarUsuariosPlataforma(registro);
    await expect(listar(adminEmpresa, null)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(registro.listar).not.toHaveBeenCalled();
  });

  it("el super admin lista todas las empresas y filtra por una en particular", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    const listar = crearListarUsuariosPlataforma(registro);
    const todas = await listar(superAdmin, null);
    expect(todas).toHaveLength(1);
    expect(todas[0]).toMatchObject({ empresaId: empresa, perfil: "JEFE_UNIDAD", activo: true });
    await listar(superAdmin, empresa);
    expect(registro.listar).toHaveBeenLastCalledWith(superAdmin, empresa);
  });

  it("las unidades del formulario salen de la empresa pedida, solo para el super admin", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    const listarUnidades = crearListarUnidadesEmpresa(registro);
    await expect(listarUnidades(superAdmin, empresa)).resolves.toEqual([
      { id: 1, codigo: "VTA", nombre: "Ventas", activa: true },
    ]);
    await expect(listarUnidades(adminEmpresa, empresa)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  });
});

describe("TK-43 · UC-62 / RN-AUT-11: modificar membresía (estado, perfil y unidades)", () => {
  it("cambia el estado de la membresía de la empresa indicada", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    await crearCambiarEstadoMembresia(registro)(superAdmin, empresa, objetivo, false);
    expect(registro.cambiarEstado).toHaveBeenCalledWith(superAdmin, empresa, objetivo, false);
  });

  it("un no super admin no cambia estados ni perfiles, sin tocar el registro", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    await expect(crearCambiarEstadoMembresia(registro)(adminEmpresa, empresa, objetivo, false))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await expect(crearModificarMembresia(registro)(adminEmpresa, empresa, objetivo, "EMPLEADO", []))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(registro.cambiarEstado).not.toHaveBeenCalled();
    expect(registro.modificarPerfilYAlcance).not.toHaveBeenCalled();
  });

  it("un JEFE_UNIDAD sin unidades se rechaza antes de persistir (RN-AUT-05)", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    await expect(crearModificarMembresia(registro)(superAdmin, empresa, objetivo, "JEFE_UNIDAD", []))
      .rejects.toMatchObject({ codigo: "USR-JEFE-SIN-UNIDAD" });
    expect(registro.modificarPerfilYAlcance).not.toHaveBeenCalled();
  });

  it("deduplica las unidades del jefe y vacía el alcance para otros perfiles", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    const unidad = idDe<"UnidadNegocio">(5);
    await crearModificarMembresia(registro)(superAdmin, empresa, objetivo, "JEFE_UNIDAD", [unidad, unidad]);
    expect(registro.modificarPerfilYAlcance).toHaveBeenCalledWith(superAdmin, empresa, objetivo, "JEFE_UNIDAD", [unidad]);
    await crearModificarMembresia(registro)(superAdmin, empresa, objetivo, "RRHH", [unidad]);
    expect(registro.modificarPerfilYAlcance).toHaveBeenLastCalledWith(superAdmin, empresa, objetivo, "RRHH", []);
  });

  it("cancelar una invitación pendiente delega en el registro de plataforma y exige plataforma", async () => {
    const cancelar = vi.fn(async () => undefined);
    const registroPlataforma = { cancelarInvitacionPendiente: cancelar } as never;
    await crearCancelarInvitacionPlataforma(registroPlataforma)(superAdmin, empresa, objetivo);
    expect(cancelar).toHaveBeenCalledWith(superAdmin, empresa, objetivo);
    await expect(crearCancelarInvitacionPlataforma(registroPlataforma)(adminEmpresa, empresa, objetivo))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  });
});

describe("TK-43 · UC-63 / RN-AUT-11: editar nombre y apellido (identidad global)", () => {
  it("recorta nombres y apellido y delega sin tocar el correo", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    await crearEditarNombreUsuario(registro)(superAdmin, objetivo, "  Ana María ", " Paz ");
    expect(registro.editarNombre).toHaveBeenCalledWith(superAdmin, objetivo, "Ana María", "Paz");
  });

  it("rechaza nombres o apellido vacíos antes de persistir", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    const editar = crearEditarNombreUsuario(registro);
    await expect(editar(superAdmin, objetivo, "  ", "Paz")).rejects.toMatchObject({ codigo: "USR-NOMBRE-VACIO" });
    await expect(editar(superAdmin, objetivo, "Ana", "")).rejects.toMatchObject({ codigo: "USR-NOMBRE-VACIO" });
    expect(registro.editarNombre).not.toHaveBeenCalled();
  });

  it("un no super admin no edita nombres", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    await expect(crearEditarNombreUsuario(registro)(adminEmpresa, objetivo, "Ana", "Paz"))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(registro.editarNombre).not.toHaveBeenCalled();
  });
});

describe("TK-43 · UC-64 / RN-AUT-15: enlace de recuperación como super admin", () => {
  it("el super admin genera el enlace resolviendo el correo en la base", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    const enlaceRecuperacion = vi.fn(async () => "https://app.example/auth/aceptar?token_hash=tok&type=recovery");
    const generar = crearGenerarRecuperacionPlataforma({ enlaceRecuperacion }, registro);
    await expect(generar(superAdmin, objetivo)).resolves.toContain("type=recovery");
    expect(registro.correoParaRecuperacion).toHaveBeenCalledWith(superAdmin, objetivo);
    expect(enlaceRecuperacion).toHaveBeenCalledWith("ana@rrhh.local");
  });

  it("sin membresías (o siendo super admin) la base devuelve NULL y no hay enlace: USR-NO-MIEMBRO", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    (registro.correoParaRecuperacion as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const enlaceRecuperacion = vi.fn(async () => "no-deberia");
    const generar = crearGenerarRecuperacionPlataforma({ enlaceRecuperacion }, registro);
    await expect(generar(superAdmin, objetivo)).rejects.toMatchObject({ codigo: "USR-NO-MIEMBRO" });
    expect(enlaceRecuperacion).not.toHaveBeenCalled();
  });

  it("un no super admin no genera enlaces de plataforma ni lee correos", async () => {
    const registro = registroBase() as unknown as RegistroUsuariosPlataforma;
    const enlaceRecuperacion = vi.fn(async () => "no-deberia");
    const generar = crearGenerarRecuperacionPlataforma({ enlaceRecuperacion }, registro);
    await expect(generar(adminEmpresa, objetivo)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(registro.correoParaRecuperacion).not.toHaveBeenCalled();
    expect(enlaceRecuperacion).not.toHaveBeenCalled();
  });
});
