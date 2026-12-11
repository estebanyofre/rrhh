import { describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { crearLoggerConsola } from "./LoggerConsola";

function loggerCapturador() {
  const lineas: Array<{ nivel: string; linea: string }> = [];
  const logger = crearLoggerConsola({
    escribir: (nivel, linea) => lineas.push({ nivel, linea }),
    escribirFallback: (linea) => lineas.push({ nivel: "fallback", linea }),
  });
  return { logger, lineas };
}

describe("logger de consola JSON", () => {
  it("LOG-01: un error inesperado queda en una sola línea JSON con stack, cause y sin detail/hint/query", async () => {
    const { logger, lineas } = loggerCapturador();
    const causaInterna = new Error("primera causa");
    const causa = Object.assign(new Error("violación de unicidad en la base"), {
      code: "23505",
      detail: "Key (email)=(alguien@prueba.local) already exists.",
      hint: "detalle interno",
      query: "insert into empleados values ('secreto')",
      cause: causaInterna,
    });
    const error = new Error("no se pudo generar la planilla", { cause: causa });

    await logger.registrar({
      operacion: "liquidacion.generarPlanilla",
      requestId: "9c1e5f6a-1234-4abc-8def-0123456789ab",
      ruta: "/liquidacion/planillas",
      entrada: { periodoId: 4, mes: 3, anio: 2027 },
      error,
    });

    expect(lineas).toHaveLength(1);
    expect(lineas[0]!.linea).not.toContain("\n");
    const registro = JSON.parse(lineas[0]!.linea) as Record<string, unknown>;
    expect(registro).toMatchObject({
      nivel: "error",
      operacion: "liquidacion.generarPlanilla",
      requestId: "9c1e5f6a-1234-4abc-8def-0123456789ab",
      ruta: "/liquidacion/planillas",
      entrada: { periodoId: 4, mes: 3, anio: 2027 },
    });
    expect(registro.hora).toEqual(expect.any(String));
    const errorSerializado = registro.error as Record<string, unknown>;
    expect(errorSerializado.nombre).toBe("Error");
    expect(errorSerializado.stack).toEqual(expect.stringContaining("no se pudo generar la planilla"));
    const causaSerializada = errorSerializado.cause as Record<string, unknown>;
    expect(causaSerializada.codigo).toBe("23505");
    expect((causaSerializada.cause as Record<string, unknown>).mensaje).toBe("primera causa");
    expect(lineas[0]!.linea).not.toContain("already exists");
    expect(lineas[0]!.linea).not.toContain("detalle interno");
    expect(lineas[0]!.linea).not.toContain("insert into empleados");
    expect(lineas[0]!.linea).not.toContain("alguien@prueba.local");
  });

  it("LOG-01: el mensaje del error se trunca a unos 500 caracteres", async () => {
    const { logger, lineas } = loggerCapturador();
    await logger.registrar({ operacion: "prueba", error: new Error("x".repeat(600)) });

    const registro = JSON.parse(lineas[0]!.linea) as { error: { mensaje: string } };
    expect(registro.error.mensaje.length).toBeLessThanOrEqual(530);
    expect(registro.error.mensaje).toContain("600");
  });

  it("LOG-02: un DomainError se registra en warn con codigoDominio y parametros, sin cambiar su mensaje", async () => {
    const { logger, lineas } = loggerCapturador();
    const error = new DomainError("LIQ-PERIODO-DUPLICADO", { periodoId: 4 });

    await logger.registrar({
      operacion: "liquidacion.generarPlanilla",
      entrada: { periodoId: 4, password: "secreto" },
      actor: { id: "u-1", perfil: "RRHH", permisos: ["planilla:generar"], alcance: "TODAS", empleadoId: null },
      error,
    });

    const registro = JSON.parse(lineas[0]!.linea) as {
      nivel: string;
      actor: unknown;
      error: { codigoDominio: string; parametros: unknown; stack: unknown };
    };
    expect(lineas[0]!.nivel).toBe("warn");
    expect(registro.nivel).toBe("warn");
    expect(registro.error.codigoDominio).toBe("LIQ-PERIODO-DUPLICADO");
    expect(registro.error.parametros).toEqual({ periodoId: 4 });
    expect(registro.error.stack).toEqual(expect.any(String));
    expect(registro.actor).toEqual({ id: "u-1", perfil: "RRHH", permisos: ["planilla:generar"], alcance: "TODAS", empleadoId: null });
    expect(JSON.stringify(registro)).not.toContain("secreto");
    expect(error.message).toBe("LIQ-PERIODO-DUPLICADO");
  });

  it("LOG-01: el registro incluye el digest que Next.js muestra en la UI (string-hash de mensaje+stack), y respeta uno ya asignado", async () => {
    const { logger, lineas } = loggerCapturador();
    const error = new Error("boom correlacionable");

    await logger.registrar({ operacion: "prueba.digest", error });
    const registro = JSON.parse(lineas[0]!.linea) as { error: { digest: string } };
    let esperado = 5381;
    const texto = error.message + (error.stack ?? "");
    for (let i = texto.length; i > 0;) esperado = (esperado * 33) ^ texto.charCodeAt(--i);
    expect(registro.error.digest).toBe(String(esperado >>> 0));

    const conDigest = Object.assign(new Error("otro"), { digest: "dig-existente" });
    await logger.registrar({ operacion: "prueba.digest", error: conDigest });
    const segundo = JSON.parse(lineas[1]!.linea) as { error: { digest: string } };
    expect(segundo.error.digest).toBe("dig-existente");
  });

  it("LOG-04: si el destino de consola falla, el logger no lanza y deja una línea de fallback", async () => {
    const fallback = vi.fn();
    const logger = crearLoggerConsola({
      escribir: () => { throw new Error("consola rota"); },
      escribirFallback: fallback,
    });

    await expect(logger.registrar({ operacion: "prueba", error: new Error("boom") })).resolves.toBeUndefined();
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback.mock.calls[0]![0]).toContain("prueba");
  });

  it("LOG deduplicado: la misma instancia no se registra dos veces", async () => {
    const { logger, lineas } = loggerCapturador();
    const error = new Error("mismo error");

    await logger.registrar({ operacion: "uno", error });
    await logger.registrar({ operacion: "dos", error });

    expect(lineas).toHaveLength(1);
  });
});
