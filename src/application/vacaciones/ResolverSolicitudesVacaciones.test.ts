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
  expect(aprobar).toHaveBeenCalledExactlyOnceWith(jefe, solicitud, undefined);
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

it("T7.2 · UC-25: al aprobar avisa por correo al empleado con su email", async () => {
  const aprobar = vi.fn().mockResolvedValue({
    email: "ana@example.com", nombres: "Ana Paz", desde: "2027-01-05", hasta: "2027-01-09", dias: 5,
  });
  const enviarAvisoSolicitud = vi.fn().mockResolvedValue(undefined);
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearAprobarSolicitudVacaciones({ aprobar }, { enviarAvisoSolicitud })(rrhh, solicitud);
  expect(enviarAvisoSolicitud).toHaveBeenCalledExactlyOnceWith({
    email: "ana@example.com", nombres: "Ana Paz", desde: "2027-01-05", hasta: "2027-01-09", dias: 5,
    resultado: "APROBADA",
  });
});

it("T7.2 · UC-25: si el correo falla, la aprobación ya guardada no se revierte", async () => {
  const aprobar = vi.fn().mockResolvedValue({
    email: "ana@example.com", nombres: "Ana Paz", desde: "2027-01-05", hasta: "2027-01-09", dias: 5,
  });
  const enviarAvisoSolicitud = vi.fn().mockRejectedValue(new Error("SMTP caído"));
  const rrhh = unUsuario({ perfil: "RRHH" });
  await expect(crearAprobarSolicitudVacaciones({ aprobar }, { enviarAvisoSolicitud })(rrhh, solicitud))
    .resolves.toBeNull(); // M3.1: UC-25 devuelve la advertencia (null sin grupos de cobertura)
});

it("T7.2 · UC-25: sin correo del empleado no se intenta enviar el aviso", async () => {
  const aprobar = vi.fn().mockResolvedValue({
    email: null, nombres: "Ana Paz", desde: "2027-01-05", hasta: "2027-01-09", dias: 5,
  });
  const enviarAvisoSolicitud = vi.fn();
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearAprobarSolicitudVacaciones({ aprobar }, { enviarAvisoSolicitud })(rrhh, solicitud);
  expect(enviarAvisoSolicitud).not.toHaveBeenCalled();
});

it("T7.2 · UC-25: al rechazar avisa por correo incluyendo el motivo", async () => {
  const rechazar = vi.fn().mockResolvedValue({
    email: "ana@example.com", nombres: "Ana Paz", desde: "2027-01-05", hasta: "2027-01-09", dias: 5,
  });
  const enviarAvisoSolicitud = vi.fn().mockResolvedValue(undefined);
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearRechazarSolicitudVacaciones({ rechazar }, { enviarAvisoSolicitud })(rrhh, solicitud, "Cubre el equipo");
  expect(enviarAvisoSolicitud).toHaveBeenCalledExactlyOnceWith({
    email: "ana@example.com", nombres: "Ana Paz", desde: "2027-01-05", hasta: "2027-01-09", dias: 5,
    resultado: "RECHAZADA", motivo: "Cubre el equipo",
  });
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
