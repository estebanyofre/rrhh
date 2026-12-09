import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearAprobarSolicitudVacaciones,
  crearCancelarSolicitudVacaciones,
  crearRechazarSolicitudVacaciones,
} from "./ResolverSolicitudesVacaciones";

const solicitud = idDe<"SolicitudVacaciones">(5);

it("UC-25 · RN-AUT-03: aprobar exige el permiso vacaciones:aprobar", async () => {
  const aprobar = vi.fn();
  await expect(crearAprobarSolicitudVacaciones({ aprobar })(unUsuario({ permisos: [] }), solicitud))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(aprobar).not.toHaveBeenCalled();
});

it("UC-25: entrega la solicitud al registro para su aprobación", async () => {
  const aprobar = vi.fn();
  const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [2] });
  await crearAprobarSolicitudVacaciones({ aprobar })(jefe, solicitud);
  expect(aprobar).toHaveBeenCalledExactlyOnceWith(jefe, solicitud);
});

it("UC-25 · RN-VAC-10: rechazar exige motivo antes de guardar", async () => {
  const rechazar = vi.fn();
  const rrhh = unUsuario({ perfil: "RRHH" });
  await expect(crearRechazarSolicitudVacaciones({ rechazar })(rrhh, solicitud, "   "))
    .rejects.toMatchObject({ codigo: "VAC-MOTIVO-REQUERIDO" });
  expect(rechazar).not.toHaveBeenCalled();
});

it("UC-25 · RN-VAC-10: rechaza con el motivo recortado", async () => {
  const rechazar = vi.fn();
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearRechazarSolicitudVacaciones({ rechazar })(rrhh, solicitud, "  Cubre el equipo  ");
  expect(rechazar).toHaveBeenCalledExactlyOnceWith(rrhh, solicitud, "Cubre el equipo");
});

it("UC-26 · RN-AUT-03: cancelar exige el permiso vacaciones:solicitar", async () => {
  const cancelar = vi.fn();
  await expect(crearCancelarSolicitudVacaciones({ cancelar })(unUsuario({ permisos: [] }), solicitud, null))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(cancelar).not.toHaveBeenCalled();
});

it("UC-26: el empleado cancela su solicitud con el comentario recortado", async () => {
  const cancelar = vi.fn();
  const empleado = unUsuario({ perfil: "EMPLEADO" });
  await crearCancelarSolicitudVacaciones({ cancelar })(empleado, solicitud, "  Cambio de planes  ");
  expect(cancelar).toHaveBeenCalledExactlyOnceWith(empleado, solicitud, "Cambio de planes");
});
