import { describe, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { empresaId, uuidDe } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";
import { cambiarEstadoMembresia, generarEnlaceRecuperacion, guardarMembresia } from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  cambiarEstadoMembresia: vi.fn(),
  generarEnlaceRecuperacion: vi.fn(),
  modificarMembresia: vi.fn(),
  editarNombreUsuario: vi.fn(),
}));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, plataforma: mocks }),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((destino: string) => {
    throw new Error(`REDIRECT:${destino}`);
  }),
}));

const superAdmin = unUsuario({ esSuperAdmin: true });
const objetivo = "00000000-0000-4000-8000-000000000201";

function datosBase(): FormData {
  const datos = new FormData();
  datos.set("empresaId", "3");
  datos.set("usuario", objetivo);
  return datos;
}

describe("TK-43 · UC-64: la acción de plataforma genera el enlace con la sesión del super admin", () => {
  it("devuelve el enlace para el id de la fila, sin correo desde el formulario", async () => {
    mocks.actual.mockResolvedValue(superAdmin);
    const enlace = "https://app.example/auth/aceptar?token_hash=tok123&type=recovery";
    mocks.generarEnlaceRecuperacion.mockResolvedValue(enlace);
    await expect(generarEnlaceRecuperacion({}, datosBase())).resolves.toEqual({ enlace });
    expect(mocks.generarEnlaceRecuperacion).toHaveBeenCalledWith(superAdmin, uuidDe<"Usuario">(objetivo));
  });

  it("mapea USR-NO-MIEMBRO a un mensaje claro y no devuelve enlace", async () => {
    mocks.actual.mockResolvedValue(superAdmin);
    mocks.generarEnlaceRecuperacion.mockRejectedValue(new DomainError("USR-NO-MIEMBRO"));
    await expect(generarEnlaceRecuperacion({}, datosBase())).resolves.toEqual({
      error: "Esa persona no tiene membresías o ya no está disponible.",
    });
  });
});

describe("TK-43 · UC-62: la acción de estado cambia solo la membresía elegida", () => {
  it("delega empresa, usuario y activo del formulario", async () => {
    mocks.actual.mockResolvedValue(superAdmin);
    mocks.cambiarEstadoMembresia.mockResolvedValue(undefined);
    const datos = datosBase();
    datos.set("activo", "false");
    await expect(cambiarEstadoMembresia({}, datos)).resolves.toEqual({});
    expect(mocks.cambiarEstadoMembresia).toHaveBeenCalledWith(
      superAdmin, empresaId(3), uuidDe<"Usuario">(objetivo), false,
    );
  });
});

describe("TK-43 · UC-62/UC-63: guardar pasa perfil y unidades antes que el nombre", () => {
  it("un jefe sin unidades devuelve el error de dominio sin persistir el nombre", async () => {
    mocks.actual.mockResolvedValue(superAdmin);
    mocks.modificarMembresia.mockRejectedValue(new DomainError("USR-JEFE-SIN-UNIDAD"));
    mocks.editarNombreUsuario.mockClear();
    const datos = datosBase();
    datos.set("nombres", "Ana");
    datos.set("apellido", "Paz");
    datos.set("perfil", "JEFE_UNIDAD");
    await expect(guardarMembresia({}, datos)).resolves.toEqual({
      error: "Seleccioná al menos una unidad de negocio de esa empresa.",
    });
    expect(mocks.editarNombreUsuario).not.toHaveBeenCalled();
  });
});
