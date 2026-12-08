import { describe, expect, it } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { exigirAlcanceSobreUnidad, exigirPermiso } from "./Autorizacion";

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
