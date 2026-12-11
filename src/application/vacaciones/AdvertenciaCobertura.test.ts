import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { evaluarCoberturaSolicitud, textoAdvertenciaCobertura } from "./AdvertenciaCobertura";

const S = idDe<"Empleado">(1);
const O = idDe<"Empleado">(2);

const horarioLv = {
  vigenteDesde: "2026-01-01", vigenteHasta: null, semanasCiclo: 1,
  reglasSemanales: [1, 2, 3, 4, 5].map((d) => ({ diaSemana: d, semanaCiclo: 1,
    tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }] })),
  reglasMensuales: [], excepciones: [],
};

const datos = {
  solicitante: S,
  desde: "2026-01-05",
  hasta: "2026-01-06",
  grupos: [{ nombre: "Gomeros", minimo: 1, integrantes: [S, O] }],
  horariosPorIntegrante: [
    { empleadoId: S, vigencias: [horarioLv] },
    { empleadoId: O, vigencias: [horarioLv] },
  ],
  aprobadas: [{ empleadoId: O, fechaDesde: "2026-01-06", fechaHasta: "2026-01-06" }],
  pendientes: [],
};

it("RN-VAC-14/15: evalúa por grupo y arma el texto no bloqueante", () => {
  const advertencias = evaluarCoberturaSolicitud(datos);
  expect(advertencias).toHaveLength(1);
  expect(advertencias[0]).toMatchObject({
    grupo: "Gomeros", fechasBajoMinimo: ["2026-01-06"], disponiblesMinimos: 0,
  });
  const texto = textoAdvertenciaCobertura(advertencias);
  expect(texto).toContain("Cobertura del grupo Gomeros");
  expect(texto).toContain("quedarían 0 de 1 disponibles");
});

it("RN-VAC-15: pendientes coincidentes advierten sin contar para el mínimo", () => {
  const conPendientes = { ...datos, aprobadas: [],
    pendientes: [{ empleadoId: O, fechaDesde: "2026-01-06", fechaHasta: "2026-01-06" }] };
  const advertencias = evaluarCoberturaSolicitud(conPendientes);
  expect(advertencias[0]?.fechasBajoMinimo).toEqual([]);
  expect(advertencias[0]?.fechasConPendientes).toEqual(["2026-01-06"]);
  const texto = textoAdvertenciaCobertura(advertencias);
  expect(texto).toContain("solicitudes pendientes");
});

it("sin advertencias devuelve null", () => {
  const sinDatos = { ...datos, grupos: [], horariosPorIntegrante: [], aprobadas: [], pendientes: [] };
  expect(textoAdvertenciaCobertura(evaluarCoberturaSolicitud(sinDatos))).toBeNull();
});
