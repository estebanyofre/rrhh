import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearGenerarPlanilla } from "./GenerarPlanilla";

it("UC-30 · RN-AUT-03: verifica el permiso antes de acceder a la planilla", async () => {
  const generar = vi.fn();
  await expect(crearGenerarPlanilla({ generar })(unUsuario({ permisos: [] }), idDe<"PeriodoLiquidacion">(1)))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(generar).not.toHaveBeenCalled();
});

it("UC-30: devuelve el resumen de líneas bloqueadas y con advertencia", async () => {
  const resumen = { planillaId: idDe<"Planilla">(3), bloqueadas: 2, advertencias: 1 };
  const generar = vi.fn().mockResolvedValue(resumen);
  const actor = unUsuario({ perfil: "RRHH" });
  const periodo = idDe<"PeriodoLiquidacion">(1);
  await expect(crearGenerarPlanilla({ generar })(actor, periodo)).resolves.toEqual(resumen);
  expect(generar).toHaveBeenCalledExactlyOnceWith(actor, periodo);
});
