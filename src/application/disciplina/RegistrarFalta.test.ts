import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearRegistrarFalta } from "./RegistrarFalta";

const hoy = () => "2028-02-29";
const actor = unUsuario({ perfil: "RRHH" });
const datos = {
  empleadoId: idDe<"Empleado">(1), tipoFaltaId: idDe<"TipoFalta">(2),
  desde: "2028-02-28", hasta: "2028-02-29",
};

it.each([
  ["2028-03-01", "2028-03-01"],
  ["2028-02-29", "2028-02-28"],
])("UC-17 · RN-FAL-01: no guarda el rango inválido %s a %s", async (desde, hasta) => {
  const guardar = vi.fn();
  await expect(crearRegistrarFalta({ guardar }, hoy)(actor, { ...datos, desde, hasta }))
    .rejects.toMatchObject({ codigo: "FAL-FECHAS-INVALIDAS" });
  expect(guardar).not.toHaveBeenCalled();
});

it("UC-17: exige permiso antes de registrar y entrega un rango válido al repositorio", async () => {
  const guardar = vi.fn();
  const registrar = crearRegistrarFalta({ guardar }, hoy);
  await expect(registrar(unUsuario({ permisos: [] }), datos)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(guardar).not.toHaveBeenCalled();
  await registrar(actor, datos);
  expect(guardar).toHaveBeenCalledExactlyOnceWith(actor, datos);
});
