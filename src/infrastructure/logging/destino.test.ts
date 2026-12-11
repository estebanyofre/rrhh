import { describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { crearLoggerDesdeEntorno, destinoDesdeEntorno, nivelMinimoDesdeEntorno } from "./destino";

describe("selector de destino de logs", () => {
  it("LOG-05: el destino por defecto es consola y un valor inválido vuelve a consola", () => {
    expect(destinoDesdeEntorno({})).toBe("consola");
    expect(destinoDesdeEntorno({ LOG_DESTINO: "base" })).toBe("base");
    expect(destinoDesdeEntorno({ LOG_DESTINO: "externo" })).toBe("externo");
    expect(destinoDesdeEntorno({ LOG_DESTINO: "basura" })).toBe("consola");
    expect(nivelMinimoDesdeEntorno({})).toBe("info");
    expect(nivelMinimoDesdeEntorno({ LOG_NIVEL: "error" })).toBe("error");
    expect(nivelMinimoDesdeEntorno({ LOG_NIVEL: "basura" })).toBe("info");
  });

  it("LOG-05: con destino base inserta la fila fuera de la transacción de negocio", async () => {
    const filas: unknown[] = [];
    const logger = crearLoggerDesdeEntorno(
      { LOG_DESTINO: "base" },
      { insertar: async (fila) => { filas.push(fila); }, escribirFallback: vi.fn() },
    );

    await logger.registrar({
      operacion: "liquidacion.generarPlanilla",
      requestId: "9c1e5f6a-1234-4abc-8def-0123456789ab",
      error: new DomainError("LIQ-PERIODO-DUPLICADO", { periodoId: 4 }),
    });

    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      nivel: "warn",
      operacion: "liquidacion.generarPlanilla",
      requestId: "9c1e5f6a-1234-4abc-8def-0123456789ab",
      codigo: "LIQ-PERIODO-DUPLICADO",
    });
    expect((filas[0] as { detalle: { codigoDominio: string } }).detalle.codigoDominio).toBe("LIQ-PERIODO-DUPLICADO");
  });

  it("LOG-05: si la base destino falla, el resultado no cambia y queda fallback en consola", async () => {
    const fallback = vi.fn();
    const logger = crearLoggerDesdeEntorno(
      { LOG_DESTINO: "base" },
      { insertar: async () => { throw new Error("base caída"); }, escribirFallback: fallback },
    );

    await expect(logger.registrar({ operacion: "prueba.base", error: new Error("boom") })).resolves.toBeUndefined();
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback.mock.calls[0]![0]).toContain("prueba.base");
  });

  it("LOG-05: con destino externo manda el mismo JSON por POST con bearer opcional", async () => {
    const llamadas: Array<{ url: string; init: RequestInit }> = [];
    const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      llamadas.push({ url: String(url), init: init! });
      return new Response(null, { status: 202 });
    }) as unknown as typeof fetch;
    const logger = crearLoggerDesdeEntorno(
      { LOG_DESTINO: "externo", LOG_WEBHOOK_URL: "https://logs.example.test/ingesta", LOG_WEBHOOK_TOKEN: "secreto-token" },
      { fetchFn, timeoutMs: 1000 },
    );

    await logger.registrar({ operacion: "prueba.externo", error: new Error("boom") });

    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]!.url).toBe("https://logs.example.test/ingesta");
    expect(llamadas[0]!.init.method).toBe("POST");
    expect((llamadas[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer secreto-token");
    expect(JSON.parse(String(llamadas[0]!.init.body))).toMatchObject({ operacion: "prueba.externo", nivel: "error" });
  });

  it("LOG-05: un destino externo caído o lento no rompe ni demora la respuesta: fallback y corte por timeout", async () => {
    const fallback = vi.fn();
    const fetchFn = vi.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("abortado")));
    })) as unknown as typeof fetch;
    const logger = crearLoggerDesdeEntorno(
      { LOG_DESTINO: "externo", LOG_WEBHOOK_URL: "https://logs.example.test/lento" },
      { fetchFn, timeoutMs: 20, escribirFallback: fallback },
    );

    const inicio = Date.now();
    await expect(logger.registrar({ operacion: "prueba.lento", error: new Error("boom") })).resolves.toBeUndefined();
    expect(Date.now() - inicio).toBeLessThan(1000);
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it("LOG-05: LOG_NIVEL=error filtra los warn de DomainError esperados", async () => {
    const lineas: string[] = [];
    const logger = crearLoggerDesdeEntorno(
      { LOG_NIVEL: "error" },
      { escribir: (_nivel, linea) => lineas.push(linea) },
    );

    await logger.registrar({ operacion: "prueba", error: new DomainError("AUT-SIN-PERMISO") });
    expect(lineas).toEqual([]);

    await logger.registrar({ operacion: "prueba", error: new Error("boom") });
    expect(lineas).toHaveLength(1);
  });
});
