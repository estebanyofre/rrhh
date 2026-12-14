import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearSolicitarVacaciones } from "./SolicitarVacaciones";

const hoy = () => "2026-06-01";
const datos = {
  empleadoId: idDe<"Empleado">(7),
  anioPeriodo: 2025,
  // TK-71: dentro de la ventana (ene 2026) y con tramo de 7 días (art. 154).
  desde: "2026-01-05",
  hasta: "2026-01-11",
  comentario: null,
  excepcion: null,
};

it("UC-24 · RN-AUT-03: exige el permiso vacaciones:solicitar antes de guardar", async () => {
  const solicitar = vi.fn();
  await expect(crearSolicitarVacaciones({ solicitar }, hoy)(unUsuario({ permisos: [] }), datos))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(solicitar).not.toHaveBeenCalled();
});

it("UC-24: un empleado solo puede pedir vacaciones para sí", async () => {
  const solicitar = vi.fn();
  const empleado = { ...unUsuario({ perfil: "EMPLEADO" }), empleadoId: idDe<"Empleado">(3) };
  await expect(crearSolicitarVacaciones({ solicitar }, hoy)(empleado, datos))
    .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
  expect(solicitar).not.toHaveBeenCalled();
});

it("UC-24 · RN-VAC-05: rechaza un período que todavía no se puede pedir", async () => {
  const solicitar = vi.fn();
  const empleado = { ...unUsuario({ perfil: "EMPLEADO" }), empleadoId: idDe<"Empleado">(7) };
  await expect(crearSolicitarVacaciones({ solicitar }, hoy)(empleado, { ...datos, anioPeriodo: 2026, desde: "2026-07-06", hasta: "2026-07-12" }))
    .rejects.toMatchObject({ codigo: "VAC-PERIODO-NO-DISPONIBLE" });
  expect(solicitar).not.toHaveBeenCalled();
});

it("UC-24 · RN-VAC-07: entrega los días corridos calculados para guardar la solicitud", async () => {
  const solicitar = vi.fn();
  const empleado = { ...unUsuario({ perfil: "EMPLEADO" }), empleadoId: idDe<"Empleado">(7) };
  await crearSolicitarVacaciones({ solicitar }, hoy)(empleado, datos);
  expect(solicitar).toHaveBeenCalledExactlyOnceWith(empleado, { ...datos, dias: 7 });
});

it("UC-24: RRHH puede solicitar vacaciones para un empleado", async () => {
  const solicitar = vi.fn();
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearSolicitarVacaciones({ solicitar }, hoy)(rrhh, { ...datos, comentario: "Pedida por RRHH" });
  expect(solicitar).toHaveBeenCalledExactlyOnceWith(rrhh, { ...datos, comentario: "Pedida por RRHH", dias: 7 });
});

it("M1.4 · UC-24: Admin puede cargar vacaciones pendientes para otro empleado", async () => {
  const solicitar = vi.fn();
  const admin = unUsuario({ perfil: "ADMIN" });
  await crearSolicitarVacaciones({ solicitar }, hoy)(admin, { ...datos, comentario: "Cargada por Admin" });
  expect(solicitar).toHaveBeenCalledExactlyOnceWith(admin, { ...datos, comentario: "Cargada por Admin", dias: 7 });
});

it("M1.4 · UC-24 · RN-AUT-04: un empleado sin legajo vinculado no puede pedir vacaciones para otro", async () => {
  const solicitar = vi.fn();
  const sinLegajo = unUsuario({ perfil: "EMPLEADO" });
  expect(sinLegajo.empleadoId).toBeNull();
  await expect(crearSolicitarVacaciones({ solicitar }, hoy)(sinLegajo, datos))
    .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
  expect(solicitar).not.toHaveBeenCalled();
});
