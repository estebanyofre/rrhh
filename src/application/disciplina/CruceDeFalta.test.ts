import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearCruceDeFalta } from "./CruceDeFalta";

const faltaId = idDe<"Falta">(5);

const datosDelLector = {
  falta: {
    faltaId: 5,
    empleadoId: idDe<"Empleado">(7),
    fechaDesde: "2026-01-05",
    fechaHasta: "2026-01-06",
    descuentaSueldo: true,
    estadoJustificacion: "SIN_JUSTIFICAR" as const,
  },
  legajo: {
    fechaIngreso: "2020-01-01",
    fechaEgreso: null,
    horarios: [{
      vigenteDesde: "2026-01-05",
      vigenteHasta: null,
      semanasCiclo: 1,
      reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
        diaSemana,
        semanaCiclo: 1,
        tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }],
      })),
      reglasMensuales: [],
      excepciones: [],
    }],
  },
};

describe("cruce de falta con jornada", () => {
  it("UC-19 · RN-FAL-11: calcula días afectados y minutos para la pantalla de la falta", async () => {
    const lector = { datosParaCruce: vi.fn().mockResolvedValue(datosDelLector) };
    const caso = crearCruceDeFalta(lector);
    const cruce = await caso(unUsuario({ perfil: "RRHH" }), faltaId);
    expect(cruce).not.toBeNull();
    expect(cruce?.minutosFaltados).toBe(840);
    expect(cruce?.diasDeTrabajo.map((d) => d.fecha)).toEqual(["2026-01-05", "2026-01-06"]);
    expect(cruce?.minutosQueDescuentan).toBe(840);
    expect(lector.datosParaCruce).toHaveBeenCalledWith(expect.anything(), faltaId);
  });

  it("UC-19 · RN-FAL-13: la falta justificada muestra los minutos sin descuento", async () => {
    const caso = crearCruceDeFalta({
      datosParaCruce: vi.fn().mockResolvedValue({
        ...datosDelLector,
        falta: { ...datosDelLector.falta, estadoJustificacion: "JUSTIFICADA" as const },
      }),
    });
    const cruce = await caso(unUsuario({ perfil: "RRHH" }), faltaId);
    expect(cruce?.minutosFaltados).toBe(840);
    expect(cruce?.minutosQueDescuentan).toBe(0);
  });

  it("UC-19: la falta no visible o inexistente devuelve nulo", async () => {
    const caso = crearCruceDeFalta({ datosParaCruce: vi.fn().mockResolvedValue(null) });
    await expect(caso(unUsuario({ perfil: "RRHH" }), faltaId)).resolves.toBeNull();
  });

  it("UC-19 · RN-AUT-03: sin faltas:revisar no consulta el cruce", async () => {
    const datosParaCruce = vi.fn();
    const caso = crearCruceDeFalta({ datosParaCruce });
    await expect(caso(unUsuario({ perfil: "FINANZAS", permisos: [] }), faltaId))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(datosParaCruce).not.toHaveBeenCalled();
  });
});
