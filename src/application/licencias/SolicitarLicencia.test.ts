import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearCargarLicenciaAutorizada, crearSolicitarLicencia } from "./SolicitarLicencia";

const hoy = () => "2026-03-01";
const datos = {
  empleadoId: idDe<"Empleado">(7),
  tipoLicenciaId: idDe<"TipoLicencia">(2),
  desde: "2026-03-02",
  hasta: "2026-03-04",
  motivo: "  Matrimonio  ",
  certificadoPresentado: false,
};

it("TK-73 · UC-86 · RN-LIC-02: exige licencias:solicitar antes de guardar", async () => {
  const solicitar = vi.fn();
  await expect(crearSolicitarLicencia({ solicitar }, hoy)(unUsuario({ permisos: [] }), datos))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(solicitar).not.toHaveBeenCalled();
});

it("TK-73 · UC-86: un empleado solo pide licencias para sí", async () => {
  const solicitar = vi.fn();
  const empleado = { ...unUsuario({ perfil: "EMPLEADO" }), empleadoId: idDe<"Empleado">(3) };
  await expect(crearSolicitarLicencia({ solicitar }, hoy)(empleado, datos))
    .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
  expect(solicitar).not.toHaveBeenCalled();
});

it("TK-73 · UC-86: calcula días corridos y limpia el motivo", async () => {
  const solicitar = vi.fn();
  const empleado = { ...unUsuario({ perfil: "EMPLEADO" }), empleadoId: idDe<"Empleado">(7) };
  await crearSolicitarLicencia({ solicitar }, hoy)(empleado, datos);
  expect(solicitar).toHaveBeenCalledExactlyOnceWith(empleado, "PROPIA", { ...datos, motivo: "Matrimonio", dias: 3 });
});

it("TK-73 · UC-86: la carga autorizada exige licencias:cargar y guarda como AUTORIZADA", async () => {
  const solicitar = vi.fn();
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearCargarLicenciaAutorizada({ solicitar }, hoy)(rrhh, { ...datos, motivo: null });
  expect(solicitar).toHaveBeenCalledExactlyOnceWith(rrhh, "AUTORIZADA", { ...datos, motivo: null, dias: 3 });

  const sinCargar = vi.fn();
  const empleado = { ...unUsuario({ perfil: "EMPLEADO" }), empleadoId: idDe<"Empleado">(7) };
  await expect(crearCargarLicenciaAutorizada({ solicitar: sinCargar }, hoy)(empleado, datos))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(sinCargar).not.toHaveBeenCalled();
});
