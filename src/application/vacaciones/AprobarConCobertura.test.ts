import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearAprobarSolicitudVacaciones } from "./ResolverSolicitudesVacaciones";
import { DomainError } from "@/domain/shared/DomainError";
import { evaluarCoberturaSolicitud } from "./AdvertenciaCobertura";

const rrhh = unUsuario({ perfil: "RRHH" });
const solicitud = idDe<"SolicitudVacaciones">(5);

const datosCobertura = {
  solicitante: idDe<"Empleado">(1),
  desde: "2026-01-05",
  hasta: "2026-01-06",
  grupos: [{ nombre: "Gomeros", minimo: 1, integrantes: [idDe<"Empleado">(1)] }],
  horariosPorIntegrante: [{ empleadoId: idDe<"Empleado">(1),
    vigencias: [{ vigenteDesde: "2026-01-01", vigenteHasta: null, semanasCiclo: 1,
      reglasSemanales: [1, 2, 3, 4, 5].map((d) => ({ diaSemana: d, semanaCiclo: 1,
        tramos: [{ desde: 540, hasta: 1020 }] })),
      reglasMensuales: [], excepciones: [] }] }],
  aprobadas: [],
  pendientes: [],
};

it("UC-25 · RN-VAC-15: RRHH aprueba con advertencia de cobertura sin bloqueo", async () => {
  // El registro calcula la advertencia dentro de su transacción y devuelve el
  // texto listo para la pantalla, junto con el destinatario del aviso.
  const caso = crearAprobarSolicitudVacaciones({
    aprobarConCobertura: async () => ({
      advertencia: "Cobertura del grupo Gomeros: los días 06/01/2026 quedarían 0 de 1 disponibles (mínimo 1). La solicitud se aprueba igual: la advertencia no bloquea la aprobación.",
      destinatario: null,
    }),
    aprobar: async () => null,
  });
  const resultado = await caso(rrhh, solicitud);
  expect(resultado).toContain("quedarían 0 de 1 disponibles");
  expect(resultado).toContain("no bloquea la aprobación");
});

it("UC-25 · RN-VAC-15: sin advertencia la aprobación devuelve null", async () => {
  const caso = crearAprobarSolicitudVacaciones({
    aprobarConCobertura: async () => ({ advertencia: null, destinatario: null }),
    aprobar: async () => null,
  });
  await expect(caso(rrhh, solicitud)).resolves.toBeNull();
});

it("UC-25 · RN-VAC-15: el evaluador pasado al registro usa el dominio puro", () => {
  const capturada: Parameters<typeof evaluarCoberturaSolicitud>[0] = {
    ...datosCobertura,
    aprobadas: [{ empleadoId: idDe<"Empleado">(1), fechaDesde: "2026-01-06", fechaHasta: "2026-01-06" }],
  };
  const advertencias = evaluarCoberturaSolicitud(capturada);
  expect(advertencias[0]).toMatchObject({ grupo: "Gomeros", disponiblesMinimos: 0 });
});

it("UC-25 · RN-VAC-15: sin vacaciones:aprobar el error sigue propagando", async () => {
  const caso = crearAprobarSolicitudVacaciones({
    aprobarConCobertura: async () => { throw new DomainError("AUT-SIN-PERMISO"); },
    aprobar: async () => null,
  });
  await expect(caso(rrhh, solicitud)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
});

it("el registro sin cobertura usa aprobar y no devuelve advertencia", async () => {
  const aprobar = vi.fn().mockResolvedValue(null);
  const caso = crearAprobarSolicitudVacaciones({ aprobar });
  await expect(caso(rrhh, solicitud)).resolves.toBeNull();
  expect(aprobar).toHaveBeenCalledExactlyOnceWith(rrhh, solicitud, undefined);
});
