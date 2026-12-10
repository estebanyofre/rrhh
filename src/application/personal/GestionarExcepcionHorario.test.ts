import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearAgregarExcepcionHorario, crearQuitarExcepcionHorario } from "./GestionarExcepcionHorario";

const empleadoId = idDe<"Empleado">(12);
const feriado = { fecha: "2026-07-09", sinJornada: true, tramos: [] };

describe("gestionar excepciones del horario", () => {
  it("UC-41 · RN-HOR-08: RRHH agrega un feriado a la vigencia abierta", async () => {
    const agregadas: unknown[] = [];
    const agregar = crearAgregarExcepcionHorario({
      async agregar(_actor, id, excepcion) {
        expect(id).toBe(empleadoId);
        agregadas.push(excepcion);
      },
    });
    await expect(agregar(unUsuario({ perfil: "RRHH" }), empleadoId, feriado)).resolves.toBeUndefined();
    expect(agregadas).toEqual([feriado]);
  });

  it("UC-41 · RN-AUT-03: sin permiso de escritura no agrega excepciones", async () => {
    const agregar = vi.fn();
    const caso = crearAgregarExcepcionHorario({ agregar });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), empleadoId, feriado))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(agregar).not.toHaveBeenCalled();
  });

  it.each(["09/07/2026", "2026-02-30"])("UC-41 · RN-HOR-08: rechaza la fecha inválida %s antes de persistir", async (fecha) => {
    const agregar = vi.fn();
    const caso = crearAgregarExcepcionHorario({ agregar });
    await expect(caso(unUsuario({ perfil: "RRHH" }), empleadoId, { fecha, sinJornada: true, tramos: [] }))
      .rejects.toMatchObject({ codigo: "HOR-EXCEPCION-INVALIDA" });
    expect(agregar).not.toHaveBeenCalled();
  });

  it("UC-41 · RN-HOR-08: rechaza una excepción con jornada y sin tramos", async () => {
    const agregar = vi.fn();
    const caso = crearAgregarExcepcionHorario({ agregar });
    await expect(caso(unUsuario({ perfil: "RRHH" }), empleadoId, { fecha: "2026-07-09", sinJornada: false, tramos: [] }))
      .rejects.toMatchObject({ codigo: "HOR-EXCEPCION-INVALIDA" });
    expect(agregar).not.toHaveBeenCalled();
  });

  it("UC-41 · RN-HOR-08: RRHH quita la excepción de una fecha", async () => {
    const quitadas: string[] = [];
    const quitar = crearQuitarExcepcionHorario({
      async quitar(_actor, id, fecha) {
        expect(id).toBe(empleadoId);
        quitadas.push(fecha);
      },
    });
    await expect(quitar(unUsuario({ perfil: "RRHH" }), empleadoId, "2026-07-09")).resolves.toBeUndefined();
    expect(quitadas).toEqual(["2026-07-09"]);
  });

  it("UC-41 · RN-AUT-03: sin permiso no quita excepciones", async () => {
    const quitar = vi.fn();
    const caso = crearQuitarExcepcionHorario({ quitar });
    await expect(caso(unUsuario({ perfil: "FINANZAS" }), empleadoId, "2026-07-09"))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(quitar).not.toHaveBeenCalled();
  });
});
