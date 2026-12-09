import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { idDe } from "@/domain/shared/Ids";
import { crearModificarPerfilYAlcance } from "./ModificarPerfilYAlcance";

it("UC-03 · RN-AUT-05: solo ADMIN modifica el perfil y un jefe conserva al menos una unidad", async () => {
  const guardar = vi.fn().mockResolvedValue(undefined);
  const modificar = crearModificarPerfilYAlcance({ guardar });
  const admin = unUsuario();
  const id = unUsuario({ id: "00000000-0000-4000-8000-000000000002" }).id;
  await expect(modificar(unUsuario({ perfil: "RRHH" }), id, "EMPLEADO", []))
    .rejects.toMatchObject({ codigo: "AUT-PERMISO-INSUFICIENTE" });
  await expect(modificar(admin, id, "JEFE_UNIDAD", []))
    .rejects.toMatchObject({ codigo: "USR-JEFE-SIN-UNIDAD" });
  expect(guardar).not.toHaveBeenCalled();
  const unidad = idDe<"UnidadNegocio">(1);
  await modificar(admin, id, "JEFE_UNIDAD", [unidad]);
  expect(guardar).toHaveBeenCalledWith(admin.id, id, "JEFE_UNIDAD", [unidad]);
});
