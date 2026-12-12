import { describe, expect, it } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { exigirAlcanceSobreUnidad, exigirEmpresaActiva, exigirPermiso, exigirPlataforma, exigirSesionVerificada } from "./Autorizacion";

describe("RN-AUT-03: toda operación exige un permiso", () => {
  it("deja pasar cuando el perfil del usuario tiene el permiso", () => {
    const admin = unUsuario({ perfil: "ADMIN" });

    expect(() => exigirPermiso(admin, "organizacion:administrar")).not.toThrow();
  });

  it("rechaza con AUT-SIN-PERMISO cuando el perfil no lo tiene", () => {
    const rrhh = unUsuario({ perfil: "RRHH" });

    let error: unknown;
    try {
      exigirPermiso(rrhh, "organizacion:administrar");
    } catch (e) {
      error = e;
    }

    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).codigo).toBe("AUT-SIN-PERMISO");
    expect((error as DomainError).parametros).toEqual({ permiso: "organizacion:administrar" });
  });
});

describe("RN-AUT-12 (TK-39): sin empresa activa no hay permisos de empresa", () => {
  it("rechaza exigirPermiso al super admin aunque su conjunto trajera el permiso", () => {
    const superAdmin = unUsuario({ esSuperAdmin: true, permisos: ["personal:leer"] });

    expect(() => exigirPermiso(superAdmin, "personal:leer")).toThrowError(
      expect.objectContaining({ codigo: "AUT-SIN-EMPRESA" }),
    );
    expect(() => exigirEmpresaActiva(superAdmin)).toThrowError(
      expect.objectContaining({ codigo: "AUT-SIN-EMPRESA" }),
    );
  });

  it("rechaza exigirPermiso sin empresa activa", () => {
    const sinEmpresa = unUsuario({ perfil: "ADMIN", empresaId: null });

    expect(() => exigirPermiso(sinEmpresa, "personal:leer")).toThrowError(
      expect.objectContaining({ codigo: "AUT-SIN-EMPRESA" }),
    );
  });

  it("el super admin pasa la barrera de plataforma y un usuario de empresa no", () => {
    expect(() => exigirPlataforma(unUsuario({ esSuperAdmin: true }))).not.toThrow();
    expect(() => exigirPlataforma(unUsuario({ perfil: "ADMIN" }))).toThrowError(
      expect.objectContaining({ codigo: "AUT-SIN-PERMISO" }),
    );
  });
});

describe("RN-AUT-22 (TK-56): una sesión pendiente no ejecuta operaciones", () => {
  it("exigirSesionVerificada rechaza la sesión pendiente", () => {
    const pendiente = unUsuario({ tieneDobleFactor: true, sesionVerificada: false });
    expect(() => exigirSesionVerificada(pendiente)).toThrowError(
      expect.objectContaining({ codigo: "AUT-SESION-PENDIENTE" }),
    );
    expect(() => exigirSesionVerificada(unUsuario())).not.toThrow();
  });

  it("exigirPermiso y exigirPlataforma cortan antes que el permiso", () => {
    const pendiente = unUsuario({ perfil: "ADMIN", tieneDobleFactor: true, sesionVerificada: false });
    expect(() => exigirPermiso(pendiente, "personal:leer")).toThrowError(
      expect.objectContaining({ codigo: "AUT-SESION-PENDIENTE" }),
    );
    const superPendiente = unUsuario({ esSuperAdmin: true, tieneDobleFactor: true, sesionVerificada: false });
    expect(() => exigirPlataforma(superPendiente)).toThrowError(
      expect.objectContaining({ codigo: "AUT-SESION-PENDIENTE" }),
    );
  });
});

describe("RN-AUT-04: el recurso debe estar en el alcance del usuario", () => {
  it("un usuario con alcance de toda la empresa accede a cualquier unidad", () => {
    const admin = unUsuario({ perfil: "ADMIN" });

    expect(() => exigirAlcanceSobreUnidad(admin, idDe<"UnidadNegocio">(99))).not.toThrow();
  });

  it("un jefe accede a una de sus unidades", () => {
    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [7, 8] });

    expect(() => exigirAlcanceSobreUnidad(jefe, idDe<"UnidadNegocio">(8))).not.toThrow();
  });

  it("rechaza con AUT-FUERA-DE-ALCANCE una unidad ajena", () => {
    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [7, 8] });

    expect(() => exigirAlcanceSobreUnidad(jefe, idDe<"UnidadNegocio">(9))).toThrowError(
      expect.objectContaining({ codigo: "AUT-FUERA-DE-ALCANCE", parametros: { unidadId: 9 } }),
    );
  });
});
