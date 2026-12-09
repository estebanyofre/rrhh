import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearCargarHoras } from "./CargarHoras";

const empleadoId = idDe<"Empleado">(7);

it("UC-29 · RN-AUT-03: exige el permiso horas:cargar antes de guardar", async () => {
  const cargar = vi.fn();
  await expect(crearCargarHoras({ cargar })(unUsuario({ permisos: [] }), empleadoId, 2027, 1, 160, null))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(cargar).not.toHaveBeenCalled();
});

it("UC-29 · RN-LIQ-03: rechaza horas negativas sin llamar al registro", async () => {
  const cargar = vi.fn();
  await expect(crearCargarHoras({ cargar })(unUsuario({ perfil: "RRHH" }), empleadoId, 2027, 1, -2, null))
    .rejects.toMatchObject({ codigo: "LIQ-HORAS-INVALIDAS" });
  expect(cargar).not.toHaveBeenCalled();
});

it("UC-29: entrega empleado, período y horas al registro", async () => {
  const cargar = vi.fn();
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearCargarHoras({ cargar })(rrhh, empleadoId, 2027, 1, 160.5, "Semana parcial");
  expect(cargar).toHaveBeenCalledExactlyOnceWith(rrhh, empleadoId, 2027, 1, 160.5, "Semana parcial");
});
