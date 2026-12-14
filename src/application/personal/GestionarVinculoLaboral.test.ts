import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearGuardarConstanciaRegistracion,
  crearRegistrarEntregaCertificado,
  crearRegistrarReingreso,
} from "./GestionarVinculoLaboral";

const empleadoId = idDe<"Empleado">(7);

it("TK-77 · UC-97 · RN-LEG-02: el reingreso exige personal:escribir", async () => {
  const reingresar = vi.fn(async () => undefined);
  await expect(crearRegistrarReingreso({ reingresar })(unUsuario({ permisos: [] }), empleadoId, {
    fechaReingreso: "2026-03-02", unidadId: 1, categoriaId: 2,
  })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(reingresar).not.toHaveBeenCalled();
});

it("TK-77 · UC-97: RRHH reingresa con unidad y categoría nuevas", async () => {
  const reingresar = vi.fn(async () => undefined);
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearRegistrarReingreso({ reingresar })(rrhh, empleadoId, {
    fechaReingreso: "2026-03-02", unidadId: 1, categoriaId: 2,
  });
  expect(reingresar).toHaveBeenCalledExactlyOnceWith(rrhh, empleadoId, {
    fechaReingreso: "2026-03-02", unidadId: 1, categoriaId: 2,
  });
});

it("TK-77 · UC-98 · RN-LEG-03: la constancia de registración exige el número y el permiso", async () => {
  const guardar = vi.fn(async () => undefined);
  const rrhh = unUsuario({ perfil: "RRHH" });
  await expect(crearGuardarConstanciaRegistracion({ guardar })(rrhh, empleadoId, "  "))
    .rejects.toMatchObject({ codigo: "LEG-CONSTANCIA-REQUERIDA" });
  expect(guardar).not.toHaveBeenCalled();
  await crearGuardarConstanciaRegistracion({ guardar })(rrhh, empleadoId, " CT-2026-001 ");
  expect(guardar).toHaveBeenCalledExactlyOnceWith(rrhh, empleadoId, "CT-2026-001");
});

it("TK-77 · UC-99 · RN-LEG-05: la entrega del certificado exige permiso y fecha válida", async () => {
  const registrar = vi.fn(async () => undefined);
  const rrhh = unUsuario({ perfil: "RRHH" });
  await expect(crearRegistrarEntregaCertificado({ registrar })(unUsuario({ permisos: [] }), empleadoId, {
    tipo: "COMPLETO", canal: "DIGITAL", fechaEntrega: "2026-03-10", evidencia: null,
  })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  await expect(crearRegistrarEntregaCertificado({ registrar })(rrhh, empleadoId, {
    tipo: "COMPLETO", canal: "DIGITAL", fechaEntrega: "10/03/2026", evidencia: null,
  })).rejects.toMatchObject({ codigo: "LEG-FECHA-INVALIDA" });
  expect(registrar).not.toHaveBeenCalled();
});
