import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { crearCalcularSaldosVacaciones } from "./CalcularSaldosVacaciones";

it("UC-23 · RN-AUT-03: exige permiso antes de calcular los saldos", async () => {
  const calcular = vi.fn();
  await expect(crearCalcularSaldosVacaciones({ calcular })(unUsuario({ permisos: [] }), 2025))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(calcular).not.toHaveBeenCalled();
});

it("UC-23: calcula los saldos del período indicado", async () => {
  const calcular = vi.fn();
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearCalcularSaldosVacaciones({ calcular })(rrhh, 2025);
  expect(calcular).toHaveBeenCalledExactlyOnceWith(rrhh, 2025);
});
