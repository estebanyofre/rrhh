import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearConsultarAdvertenciaCobertura } from "./AdvertenciaCobertura";

const rrhh = unUsuario({ perfil: "RRHH" });
const empleado = idDe<"Empleado">(7);

describe("consultar advertencia de cobertura al elegir fechas (UC-24 · RN-VAC-15)", () => {
  it("devuelve el texto de la advertencia sin guardar nada", async () => {
    const texto = "Cobertura del grupo Gomeros: los días 06/01/2027 quedarían 0 de 1 disponibles.";
    const consultarAdvertencia = vi.fn().mockResolvedValue(texto);
    const caso = crearConsultarAdvertenciaCobertura({ consultarAdvertencia });
    await expect(caso(rrhh, empleado, "2027-01-04", "2027-01-08")).resolves.toBe(texto);
    expect(consultarAdvertencia).toHaveBeenCalledExactlyOnceWith(rrhh, empleado, "2027-01-04", "2027-01-08");
  });

  it("sin grupos de cobertura devuelve null", async () => {
    const caso = crearConsultarAdvertenciaCobertura({ consultarAdvertencia: vi.fn().mockResolvedValue(null) });
    await expect(caso(rrhh, empleado, "2027-01-04", "2027-01-08")).resolves.toBeNull();
  });

  it("RN-AUT-03: sin vacaciones:solicitar no consulta", async () => {
    const consultarAdvertencia = vi.fn();
    const caso = crearConsultarAdvertenciaCobertura({ consultarAdvertencia });
    await expect(caso(unUsuario({ permisos: [] }), empleado, "2027-01-04", "2027-01-08"))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(consultarAdvertencia).not.toHaveBeenCalled();
  });

  it("RN-AUT-04: un empleado solo consulta su propia cobertura", async () => {
    const caso = crearConsultarAdvertenciaCobertura({ consultarAdvertencia: vi.fn() });
    const empleadoPerfil = { ...unUsuario({ perfil: "EMPLEADO" }), empleadoId: idDe<"Empleado">(3) };
    await expect(caso(empleadoPerfil, empleado, "2027-01-04", "2027-01-08"))
      .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
  });
});
