import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearAsignarRegimenLaboral, type AsignacionLaboralDatos } from "./AsignarRegimenLaboral";
import { crearEstablecimiento } from "./GestionarEstablecimientos";

const datos: AsignacionLaboralDatos = {
  empleadoId: idDe<"Empleado">(1),
  establecimientoId: idDe<"Establecimiento">(2),
  regimen: "Relación de dependencia — régimen general",
  convenio: "CCT 130/75",
  fuente: "Contrato y recibo validados por el estudio",
  validadoPor: "Estudio contable",
  vigenteDesde: "2026-01-01",
  motivo: null,
};

describe("TK-70 · UC-82: asignar régimen laboral", () => {
  it("RN-AUT-03 (TK-70): sin personal:escribir no persiste ninguna asignación", async () => {
    const asignarLaboral = vi.fn();
    const asignar = crearAsignarRegimenLaboral({ asignarLaboral });
    await expect(asignar(unUsuario({ perfil: "JEFE_UNIDAD" }), datos))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(asignarLaboral).not.toHaveBeenCalled();
  });

  it("RN-LAB-01 (TK-70): el régimen y la fuente son obligatorios antes de persistir", async () => {
    const asignarLaboral = vi.fn();
    const asignar = crearAsignarRegimenLaboral({ asignarLaboral });
    await expect(asignar(unUsuario({ perfil: "RRHH" }), { ...datos, regimen: "  " }))
      .rejects.toMatchObject({ codigo: "LAB-REGIMEN-REQUERIDO" });
    await expect(asignar(unUsuario({ perfil: "RRHH" }), { ...datos, fuente: "" }))
      .rejects.toMatchObject({ codigo: "LAB-FUENTE-REQUERIDA" });
    expect(asignarLaboral).not.toHaveBeenCalled();
  });

  it("UC-82 (TK-70): RRHH asigna y el registro recibe los datos tal cual", async () => {
    const asignarLaboral = vi.fn().mockResolvedValue(undefined);
    const asignar = crearAsignarRegimenLaboral({ asignarLaboral });
    await expect(asignar(unUsuario({ perfil: "RRHH" }), datos)).resolves.toBeUndefined();
    expect(asignarLaboral).toHaveBeenCalledWith(expect.objectContaining({ perfil: "RRHH" }), datos);
  });
});

describe("TK-70 · UC-83: gestionar establecimientos", () => {
  it("RN-LAB-04 (TK-70): código y nombre son obligatorios antes de persistir", async () => {
    const guardarEstablecimiento = vi.fn();
    const crear = crearEstablecimiento({ guardarEstablecimiento });
    await expect(crear(unUsuario({ perfil: "RRHH" }), { codigo: " ", nombre: "Planta", jurisdiccion: null }))
      .rejects.toMatchObject({ codigo: "LAB-CODIGO-REQUERIDO" });
    await expect(crear(unUsuario({ perfil: "RRHH" }), { codigo: "P1", nombre: "", jurisdiccion: null }))
      .rejects.toMatchObject({ codigo: "LAB-NOMBRE-REQUERIDO" });
    expect(guardarEstablecimiento).not.toHaveBeenCalled();
  });

  it("RN-AUT-03 (TK-70): un jefe sin personal:escribir no crea establecimientos", async () => {
    const guardarEstablecimiento = vi.fn();
    const crear = crearEstablecimiento({ guardarEstablecimiento });
    await expect(crear(unUsuario({ perfil: "JEFE_UNIDAD" }), { codigo: "P1", nombre: "Planta", jurisdiccion: null }))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardarEstablecimiento).not.toHaveBeenCalled();
  });
});
