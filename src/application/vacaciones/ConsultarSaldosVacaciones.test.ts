import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { crearConsultarSaldosVacaciones } from "./ConsultarSaldosVacaciones";

it("UC-23 · RN-AUT-03: exige permiso antes de consultar los saldos", async () => {
  const consultar = vi.fn();
  await expect(crearConsultarSaldosVacaciones({ consultar })(unUsuario({ permisos: [] }), 2025))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(consultar).not.toHaveBeenCalled();
});

it("UC-23: devuelve los saldos del período indicado", async () => {
  const saldos = [{
    empleadoId: 7, legajo: "7", apellido: "Paz", nombres: "Ana", anioPeriodo: 2025,
    diasCorresponden: 21, aniosAntiguedad: 5, diasTrabajados: 365,
    diasUsados: 4, diasPendientes: 17, calculadoEn: "2026-01-02T00:00:00Z",
  }];
  const consultar = vi.fn().mockResolvedValue(saldos);
  const rrhh = unUsuario({ perfil: "RRHH" });
  await expect(crearConsultarSaldosVacaciones({ consultar })(rrhh, 2025)).resolves.toEqual(saldos);
  expect(consultar).toHaveBeenCalledExactlyOnceWith(rrhh, 2025);
});
