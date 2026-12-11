import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearConsultarConflictosCobertura,
  crearConsultarGruposCobertura,
  crearDesactivarGrupoCobertura,
  crearGuardarGrupoCobertura,
} from "./GestionarGruposCobertura";

const empresaId = idDe<"Empresa">(1);
const rrhh = unUsuario({ perfil: "RRHH" });

const grupo = {
  empresaId,
  grupoId: null as number | null,
  nombre: "Gomeros",
  minimo: 1,
  activo: true,
  integrantes: [idDe<"Empleado">(5), idDe<"Empleado">(6)],
};

describe("gestionar grupos de cobertura (UC-44)", () => {
  it("RRHH guarda un grupo nuevo con sus integrantes", async () => {
    const guardados: unknown[] = [];
    const caso = crearGuardarGrupoCobertura({ async guardar(actor, datos) { guardados.push(datos); } });
    await expect(caso(rrhh, grupo)).resolves.toBeUndefined();
    expect(guardados).toEqual([grupo]);
  });

  it("UC-44: guarda una edición de grupo existente (grupoId presente)", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarGrupoCobertura({ guardar });
    await caso(rrhh, { ...grupo, grupoId: 4, minimo: 2 });
    expect(guardar).toHaveBeenCalledWith(rrhh, { ...grupo, grupoId: 4, minimo: 2 });
  });

  it("UC-44 · RN-AUT-03: un empleado sin vacaciones:administrar no configura grupos", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarGrupoCobertura({ guardar });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), grupo))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("UC-44 · RN-VAC-13: rechaza integrantes duplicados antes de persistir", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarGrupoCobertura({ guardar });
    await expect(caso(rrhh, { ...grupo, integrantes: [idDe<"Empleado">(5), idDe<"Empleado">(5)] }))
      .rejects.toMatchObject({ codigo: "VAC-GRUPO-INTEGRANTES-DUPLICADOS" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("UC-44: lista los grupos de la empresa con vacaciones:administrar", async () => {
    const grupos = [{ grupoId: 1, nombre: "Gomeros", minimo: 1, activo: true, integrantes: [] }];
    const caso = crearConsultarGruposCobertura({ consultar: vi.fn().mockResolvedValue(grupos) });
    await expect(caso(rrhh, empresaId)).resolves.toEqual(grupos);
  });

  it("UC-44 · RN-AUT-03: sin vacaciones:administrar no lista grupos", async () => {
    const consultar = vi.fn();
    const caso = crearConsultarGruposCobertura({ consultar });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), empresaId))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(consultar).not.toHaveBeenCalled();
  });

  it("UC-44: desactivar un grupo conserva sus datos", async () => {
    const desactivar = vi.fn();
    const caso = crearDesactivarGrupoCobertura({ desactivar });
    await expect(caso(rrhh, 4)).resolves.toBeUndefined();
    expect(desactivar).toHaveBeenCalledWith(rrhh, 4);
  });
});

describe("consultar conflictos preexistentes (RN-VAC-16)", () => {
  const datosConflictos = {
    bloque: {
      grupo: { grupoId: 1, nombre: "Gomeros", minimo: 1, integrantes: [{ empleadoId: 5, fechaIngreso: "2020-01-01", fechaEgreso: null }] },
      aprobadas: [{ empleadoId: 5, fechaDesde: "2027-01-06", fechaHasta: "2027-01-07" }],
    },
  };
  const horarios = [{
    vigenteDesde: "2026-01-01", vigenteHasta: null, semanasCiclo: 1,
    reglasSemanales: [1, 2, 3, 4, 5].map((d) => ({ diaSemana: d, semanaCiclo: 1,
      tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }] })),
    reglasMensuales: [], excepciones: [],
  }];

  it("RN-VAC-16: informa los conflictos preexistentes al activar una regla", async () => {
    const lector = { datosConflictos: vi.fn().mockResolvedValue([datosConflictos.bloque]), horariosDeEmpleado: vi.fn().mockResolvedValue(horarios) };
    const caso = crearConsultarConflictosCobertura(lector);
    const conflictos = await caso(rrhh, empresaId, "2027-01-06", "2027-01-07");
    expect(conflictos).toHaveLength(1);
    expect(conflictos[0]).toMatchObject({ grupo: "Gomeros", fechasBajoMinimo: ["2027-01-06", "2027-01-07"], disponiblesMinimos: 0 });
  });

  it("RN-VAC-16: sin conflictos devuelve lista vacía", async () => {
    const lector = { datosConflictos: vi.fn().mockResolvedValue([]), horariosDeEmpleado: vi.fn() };
    const caso = crearConsultarConflictosCobertura(lector);
    await expect(caso(rrhh, empresaId, "2027-01-06", "2027-01-07")).resolves.toEqual([]);
  });

  it("UC-44 · RN-AUT-03: sin vacaciones:administrar no consulta conflictos", async () => {
    const datosConflictos = vi.fn();
    const caso = crearConsultarConflictosCobertura({ datosConflictos, horariosDeEmpleado: vi.fn() });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), empresaId, "2027-01-06", "2027-01-07"))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(datosConflictos).not.toHaveBeenCalled();
  });
});
