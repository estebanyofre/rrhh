import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuidDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearGenerarRecuperacion } from "./GenerarRecuperacion";

const objetivo = uuidDe<"Usuario">("00000000-0000-4000-8000-000000000201");

function preparar() {
  const enlaceRecuperacion = vi.fn(async () => "https://app.example/auth/aceptar?token_hash=tok&type=recovery");
  const correoDeMiembro = vi.fn(async (): Promise<string | null> => "persona@rrhh.local");
  const generar = crearGenerarRecuperacion({ enlaceRecuperacion }, { correoDeMiembro });
  return { generar, enlaceRecuperacion, correoDeMiembro };
}

beforeEach(() => vi.clearAllMocks());

describe("generar enlace de recuperación", () => {
  it("UC-60 · RN-AUT-03: sin usuarios:administrar no lee el correo ni genera el enlace", async () => {
    const { generar, enlaceRecuperacion, correoDeMiembro } = preparar();
    const actor = unUsuario({ perfil: "EMPLEADO", permisos: [] });
    await expect(generar(actor, objetivo)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(correoDeMiembro).not.toHaveBeenCalled();
    expect(enlaceRecuperacion).not.toHaveBeenCalled();
  });

  it("UC-60 · RN-AUT-04: un objetivo que no es miembro de la empresa activa no genera enlace", async () => {
    const { generar, enlaceRecuperacion, correoDeMiembro } = preparar();
    correoDeMiembro.mockResolvedValue(null);
    await expect(generar(unUsuario({ perfil: "RRHH" }), objetivo)).rejects.toMatchObject({ codigo: "USR-NO-MIEMBRO" });
    expect(enlaceRecuperacion).not.toHaveBeenCalled();
  });

  it("UC-60: RRHH genera el enlace para un miembro resolviendo su correo en la base", async () => {
    const { generar, enlaceRecuperacion, correoDeMiembro } = preparar();
    const actor = unUsuario({ perfil: "RRHH" });
    await expect(generar(actor, objetivo)).resolves.toContain("type=recovery");
    expect(correoDeMiembro).toHaveBeenCalledWith(actor, objetivo);
    expect(enlaceRecuperacion).toHaveBeenCalledWith("persona@rrhh.local");
  });

  it("UC-60: ADMIN también genera el enlace, incluso para otro usuario con perfil ADMIN", async () => {
    const { generar } = preparar();
    await expect(generar(unUsuario({ perfil: "ADMIN" }), objetivo)).resolves.toContain("token_hash=tok");
  });
});
