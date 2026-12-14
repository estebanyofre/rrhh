import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import type { CodigoPermiso } from "@/domain/identidad/Permiso";
import { unUsuario } from "@/testing/usuario";
import { crearConsultarMisRecibos } from "./ConsultarMisRecibos";

it("TK-74 · UC-38: con empresa activa exige planilla:leer", async () => {
  const consultar = vi.fn(async () => []);
  await expect(crearConsultarMisRecibos({ consultar })(unUsuario({ permisos: [] })))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(consultar).not.toHaveBeenCalled();
});

it("TK-74 · RN-REC-04: el exempleado con legajo vinculado consulta sin empresa activa (la base aplica el alcance)", async () => {
  const consultar = vi.fn(async () => []);
  const exempleado = {
    ...unUsuario({ perfil: "EMPLEADO", empresaId: null }),
    empleadoId: idDe<"Empleado">(7),
    permisos: new Set<CodigoPermiso>(),
  };
  await crearConsultarMisRecibos({ consultar })(exempleado);
  expect(consultar).toHaveBeenCalledExactlyOnceWith(exempleado);
});

it("TK-74 · RN-REC-04: sin empresa ni legajo vinculado no hay acceso", async () => {
  const consultar = vi.fn(async () => []);
  const sinVinculo = { ...unUsuario({ perfil: "EMPLEADO", empresaId: null }), permisos: new Set<CodigoPermiso>() };
  await expect(crearConsultarMisRecibos({ consultar })(sinVinculo))
    .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
  expect(consultar).not.toHaveBeenCalled();
});
