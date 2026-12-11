import { describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { resumirActor, type Logger, type RegistroDeError } from "@/application/shared/Logger";
import { conRegistro } from "@/lib/container";
import { unUsuario } from "@/testing/usuario";

function loggerFalso(sobrescribir?: Partial<Logger>) {
  const registrar = vi.fn(async (_registro: RegistroDeError) => undefined);
  return { registrar, logger: { registrar, ...sobrescribir } satisfies Logger };
}

describe("wrapper conRegistro del contenedor", () => {
  it("el resumen del actor no incluye email ni nombre", () => {
    const resumen = resumirActor(unUsuario({ perfil: "RRHH" }));
    expect(resumen.perfil).toBe("RRHH");
    expect(resumen.alcance).toBe("TODAS");
    expect(resumen.permisos).toContain("planilla:generar");
    expect(resumen).not.toHaveProperty("email");
    expect(resumen).not.toHaveProperty("nombre");
  });

  it("éxito: no loguea y devuelve el resultado (también sincrónico)", async () => {
    const { logger, registrar } = loggerFalso();
    const asincrona = conRegistro(logger, "prueba.ok", async () => 42);
    await expect(asincrona()).resolves.toBe(42);

    const sincronica = conRegistro(logger, "prueba.sync", () => 5);
    expect(sincronica()).toBe(5);
    expect(registrar).not.toHaveBeenCalled();
  });

  it("DomainError: registra con operación, actor resumido y entrada sin el actor, y relanza la misma instancia", async () => {
    const { logger, registrar } = loggerFalso();
    const actor = unUsuario({ perfil: "RRHH" });
    const error = new DomainError("LIQ-PERIODO-DUPLICADO", { periodoId: 4 });
    const fn = conRegistro(logger, "liquidacion.generarPlanilla", async (_actor: typeof actor, periodoId: number) => {
      throw error;
    });

    await expect(fn(actor, 4)).rejects.toBe(error);
    expect(registrar).toHaveBeenCalledTimes(1);
    const registro = registrar.mock.calls[0]![0];
    expect(registro.operacion).toBe("liquidacion.generarPlanilla");
    expect(registro.error).toBe(error);
    expect(registro.actor).toMatchObject({ perfil: "RRHH", alcance: "TODAS" });
    expect(registro.actor).not.toHaveProperty("email");
    expect(registro.entrada).toBe(4);
  });

  it("reconoce el actor aunque no sea el primer argumento y atrapa throws sincrónicos", async () => {
    const { logger, registrar } = loggerFalso();
    const actor = unUsuario();
    const error = new Error("sincontinent");
    const fn = conRegistro(logger, "prueba.orden", (_cmd: { periodoId: number }, _actor: typeof actor) => {
      throw error;
    });

    await expect(fn({ periodoId: 7 }, actor)).rejects.toBe(error);
    const registro = registrar.mock.calls[0]![0];
    expect(registro.entrada).toEqual({ periodoId: 7 });
    expect(registro.actor).toMatchObject({ perfil: "ADMIN" });
  });

  it("LOG-04: si el logger falla, la operación sigue relanzando el error original", async () => {
    const registrar = vi.fn(async () => { throw new Error("logger roto"); });
    const error = new Error("original");
    const fn = conRegistro({ registrar }, "prueba.logger-roto", async () => { throw error; });

    await expect(fn()).rejects.toBe(error);
  });
});
