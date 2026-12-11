import { describe, expect, it } from "vitest";
import { crearOnRequestError } from "@/instrumentation";
import { crearLoggerConsola } from "./LoggerConsola";

const requestId = "9c1e5f6a-1234-4abc-8def-0123456789ab";

function capturador() {
  const lineas: string[] = [];
  const logger = crearLoggerConsola({ escribir: (_nivel, linea) => lineas.push(linea) });
  return { logger, lineas };
}

describe("onRequestError de instrumentation", () => {
  it("delega al logger con digest, ruta sin query, requestId y headers en allowlist (nunca cookie ni authorization)", async () => {
    const { logger, lineas } = capturador();
    const manejar = crearOnRequestError(logger);
    const error = Object.assign(new Error("explotó la página"), { digest: "dig-123" });

    await manejar(error, {
      path: "/liquidacion/planillas?email=alguien@prueba.local",
      method: "POST",
      headers: {
        "x-request-id": requestId,
        "user-agent": `AgenteDePrueba/${"x".repeat(300)}`,
        cookie: "sb-secreto=abc",
        authorization: "Bearer secreto",
      },
    }, {
      routePath: "/liquidacion/planillas",
      routeType: "action",
      routerKind: "App Router",
      renderSource: "server-rendering",
    });

    expect(lineas).toHaveLength(1);
    const registro = JSON.parse(lineas[0]!) as {
      operacion: string;
      requestId: string;
      ruta: string;
      error: { digest: string };
      contexto: Record<string, unknown>;
    };
    expect(registro.requestId).toBe(requestId);
    expect(registro.ruta).toBe("/liquidacion/planillas");
    expect(registro.operacion).toBe("/liquidacion/planillas");
    expect(registro.error.digest).toBe("dig-123");
    expect(registro.contexto).toMatchObject({
      metodo: "POST",
      routePath: "/liquidacion/planillas",
      routeType: "action",
      routerKind: "App Router",
    });
    const texto = lineas[0]!;
    expect(texto).not.toContain("alguien@prueba.local");
    expect(texto).not.toContain("sb-secreto");
    expect(texto).not.toContain("Bearer secreto");
    expect(texto.toLowerCase()).not.toContain("cookie");
    expect((registro.contexto["user-agent"] as string).length).toBeLessThan(300);
  });

  it("saltea un error que el wrapper ya registró (misma instancia)", async () => {
    const { logger, lineas } = capturador();
    const manejar = crearOnRequestError(logger);
    const error = new Error("ya registrado");

    await logger.registrar({ operacion: "liquidacion.generarPlanilla", error });
    await manejar(error, { path: "/x", method: "GET", headers: {} }, {
      routePath: "/x", routeType: "render", routerKind: "App Router", renderSource: "server-rendering",
    });

    expect(lineas).toHaveLength(1);
    expect(JSON.parse(lineas[0]!)).toMatchObject({ operacion: "liquidacion.generarPlanilla" });
  });
});
