import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { crearConsultarCalendarioVacaciones } from "./ConsultarCalendarioVacaciones";

it("UC-27 · RN-AUT-03: exige el permiso vacaciones:leer antes de consultar", async () => {
  const consultarCalendario = vi.fn();
  await expect(crearConsultarCalendarioVacaciones({ consultarCalendario })(unUsuario({ permisos: [] }), "2027-01-01", "2027-01-31", null))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(consultarCalendario).not.toHaveBeenCalled();
});

it("UC-27: rechaza un rango invertido", async () => {
  const consultarCalendario = vi.fn();
  await expect(crearConsultarCalendarioVacaciones({ consultarCalendario })(unUsuario({ perfil: "RRHH" }), "2027-02-01", "2027-01-01", null))
    .rejects.toMatchObject({ codigo: "VAC-FECHAS-INVALIDAS" });
  expect(consultarCalendario).not.toHaveBeenCalled();
});

it("UC-27: devuelve el calendario del rango pedido", async () => {
  const calendario = { solicitudes: [], ausenciasPorDia: [{ fecha: "2027-01-06", cantidad: 2 }] };
  const consultarCalendario = vi.fn().mockResolvedValue(calendario);
  const rrhh = unUsuario({ perfil: "RRHH" });
  await expect(crearConsultarCalendarioVacaciones({ consultarCalendario })(rrhh, "2027-01-01", "2027-01-31", null))
    .resolves.toEqual(calendario);
  expect(consultarCalendario).toHaveBeenCalledExactlyOnceWith(rrhh, "2027-01-01", "2027-01-31", null);
});
