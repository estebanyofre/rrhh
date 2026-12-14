import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearAprobarLicencia,
  crearCancelarLicencia,
  crearRechazarLicencia,
} from "./ResolverLicencias";

const licenciaId = idDe<"Licencia">(5);

it("TK-73 · UC-87: aprobar exige licencias:aprobar", async () => {
  const aprobar = vi.fn();
  await expect(crearAprobarLicencia({ aprobar })(unUsuario({ permisos: [] }), licenciaId))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(aprobar).not.toHaveBeenCalled();
});

it("TK-73 · UC-87 · RN-LIC-03: rechazar exige motivo", async () => {
  const rechazar = vi.fn();
  const rrhh = unUsuario({ perfil: "RRHH" });
  await expect(crearRechazarLicencia({ rechazar })(rrhh, licenciaId, "  "))
    .rejects.toMatchObject({ codigo: "LIC-MOTIVO-REQUERIDO" });
  expect(rechazar).not.toHaveBeenCalled();
  await crearRechazarLicencia({ rechazar })(rrhh, licenciaId, " Sin certificado válido ");
  expect(rechazar).toHaveBeenCalledExactlyOnceWith(rrhh, licenciaId, "Sin certificado válido");
});

it("TK-73 · UC-89: cancelar exige licencias:solicitar", async () => {
  const cancelar = vi.fn();
  await expect(crearCancelarLicencia({ cancelar })(unUsuario({ permisos: [] }), licenciaId))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(cancelar).not.toHaveBeenCalled();
});
