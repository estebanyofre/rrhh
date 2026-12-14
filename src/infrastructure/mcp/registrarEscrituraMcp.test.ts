import { createHash } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import {
  crearRegistroEscrituraMcp,
  type ActorEscrituraMcp,
  type SelloEscrituraMcp,
} from "./registrarEscrituraMcp";

/**
 * TK-89: registrador de escritura MCP. El servidor es un falso que solo
 * captura `registerTool` (config + handler + disable): así se prueba el
 * contrato del registrador sin transporte ni SDK de cliente.
 */
const entradaEscritura = z.object({
  claveIdempotencia: z.string(),
  valor: z.number(),
  payload: z.record(z.string(), z.unknown()).optional(),
});
type EntradaEscritura = z.output<typeof entradaEscritura>;

const salidaEscritura = z.object({ ok: z.boolean(), valor: z.number() });
type SalidaEscritura = z.output<typeof salidaEscritura>;
type RespuestaEjecucion = { resultado: SalidaEscritura; repetida: boolean };
type TipoEjecutar = (
  actor: ContextoUsuario,
  entrada: EntradaEscritura,
  sello: SelloEscrituraMcp,
) => Promise<RespuestaEjecucion>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ERROR_GENERICO = "Error interno de la herramienta.";

interface ConfigCapturada {
  title?: string;
  description?: string;
  inputSchema?: unknown;
  outputSchema?: unknown;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
}

interface ResultadoHandler {
  isError?: boolean;
  structuredContent?: Record<string, unknown>;
  content?: readonly { type?: unknown; text?: unknown }[];
}
type HandlerCapturado = (entrada: unknown) => Promise<ResultadoHandler>;

interface HerramientaRegistrada {
  nombre: string;
  config: ConfigCapturada;
  handler: HandlerCapturado;
  disable: ReturnType<typeof vi.fn>;
}

type AuditarMcp = (operacion: string, resultado: string, correlacion: string) => Promise<boolean>;

function montar(opciones: { actorMcp?: ActorEscrituraMcp; auditar?: AuditarMcp } = {}) {
  const registradas: HerramientaRegistrada[] = [];
  const servidorFalso = {
    registerTool: (nombre: string, config: unknown, handler: unknown) => {
      const disable = vi.fn();
      registradas.push({
        nombre,
        config: config as ConfigCapturada,
        handler: handler as HandlerCapturado,
        disable,
      });
      return { disable };
    },
  };
  const auditar = opciones.auditar ?? vi.fn(async (): Promise<boolean> => true);
  const actorMcp: ActorEscrituraMcp = opciones.actorMcp ?? {
    actor: unUsuario({ permisos: ["feriados:administrar"] }),
    conexionId: "conexion-123",
    puedeEscribir: true,
  };
  const registrar = crearRegistroEscrituraMcp(servidorFalso as unknown as McpServer, actorMcp, auditar);
  return { registrar, registradas, auditar, actorMcp };
}

interface OpcionesHerramienta {
  nombre?: string;
  destructiva?: boolean;
  autorizada?: (actor: ContextoUsuario) => boolean;
  claveIdempotencia?: (entrada: EntradaEscritura) => string;
  payloadCanonico?: (entrada: EntradaEscritura) => unknown;
  ejecutar?: TipoEjecutar;
}

function herramienta(opciones: OpcionesHerramienta = {}) {
  return {
    nombre: opciones.nombre ?? "escribir_algo",
    titulo: "Escribir algo",
    descripcion: "Escribe algo de prueba para verificar el registrador de escritura.",
    destructiva: opciones.destructiva ?? true,
    entrada: entradaEscritura,
    salida: salidaEscritura,
    autorizada: opciones.autorizada ?? ((): boolean => true),
    claveIdempotencia:
      opciones.claveIdempotencia ?? ((entrada: EntradaEscritura): string => entrada.claveIdempotencia),
    payloadCanonico:
      opciones.payloadCanonico ?? ((entrada: EntradaEscritura): unknown => entrada.payload ?? { valor: entrada.valor }),
    ejecutar:
      opciones.ejecutar
      ?? (async (): Promise<RespuestaEjecucion> => ({ resultado: { ok: true, valor: 42 }, repetida: false })),
  };
}

function textoDe(resultado: unknown): string {
  const contenido =
    typeof resultado === "object" && resultado !== null && "content" in resultado
      ? (resultado as { content: unknown }).content
      : undefined;
  if (!Array.isArray(contenido)) return "";
  return contenido
    .filter(
      (parte): parte is { type: "text"; text: string } =>
        typeof parte === "object"
        && parte !== null
        && (parte as { type?: unknown }).type === "text",
    )
    .map((parte) => parte.text)
    .join("\n");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("crearRegistroEscrituraMcp (TK-89)", () => {
  it("registra siempre con anotaciones de escritura y destructiveHint segun la herramienta, sin deshabilitar si puedeEscribir y esta autorizada", () => {
    const { registrar, registradas } = montar();

    registrar(herramienta({ destructiva: true }));
    registrar(herramienta({ nombre: "escribir_otra", destructiva: false }));

    expect(registradas).toHaveLength(2);
    expect(registradas[0]!.config).toMatchObject({
      title: "Escribir algo",
      description: "Escribe algo de prueba para verificar el registrador de escritura.",
    });
    expect(registradas[0]!.config.inputSchema).toBe(entradaEscritura);
    expect(registradas[0]!.config.outputSchema).toBe(salidaEscritura);
    expect(registradas[0]!.config.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    });
    expect(registradas[1]!.config.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    });
    expect(registradas[0]!.disable).not.toHaveBeenCalled();
    expect(registradas[1]!.disable).not.toHaveBeenCalled();
  });

  it("deshabilita si autorizada(actor) es false, aunque puedeEscribir sea true", () => {
    const { registrar, registradas } = montar();

    registrar(herramienta({ autorizada: () => false }));

    expect(registradas).toHaveLength(1);
    expect(registradas[0]!.disable).toHaveBeenCalledTimes(1);
  });

  it("no puedeEscribir deshabilita aunque autorizada devuelva true", () => {
    const { registrar, registradas } = montar({
      actorMcp: { actor: unUsuario(), conexionId: "conexion-123", puedeEscribir: false },
    });

    registrar(herramienta({ autorizada: () => true }));

    expect(registradas).toHaveLength(1);
    expect(registradas[0]!.disable).toHaveBeenCalledTimes(1);
  });

  it("arma el sello con conexion, clave y correlacion por invocacion, y huella SHA256 estable ante el orden de claves", async () => {
    const sellos: SelloEscrituraMcp[] = [];
    const ejecutar = vi.fn(async (
      _actor: ContextoUsuario,
      _entrada: EntradaEscritura,
      sello: SelloEscrituraMcp,
    ): Promise<RespuestaEjecucion> => {
      sellos.push(sello);
      return { resultado: { ok: true, valor: 42 }, repetida: false };
    });
    const { registrar, registradas } = montar();
    registrar(herramienta({ ejecutar, payloadCanonico: (entrada) => entrada.payload }));
    const handler = registradas[0]!.handler;

    await handler({
      claveIdempotencia: "clave-estable-1",
      valor: 1,
      payload: { b: 2, a: 1, lista: [{ y: 2, x: 1 }, { y: 4, x: 3 }], anidado: { d: 4, c: 3 }, descartado: undefined },
    });
    await handler({
      claveIdempotencia: "clave-estable-1",
      valor: 1,
      payload: { a: 1, b: 2, anidado: { c: 3, d: 4 }, lista: [{ x: 1, y: 2 }, { x: 3, y: 4 }] },
    });
    // Mismo contenido con el orden del array cambiado: la huella cambia (los arrays no se reordenan).
    await handler({
      claveIdempotencia: "clave-estable-1",
      valor: 1,
      payload: { a: 1, b: 2, anidado: { c: 3, d: 4 }, lista: [{ x: 3, y: 4 }, { x: 1, y: 2 }] },
    });

    const huellaEsperada = createHash("sha256")
      .update('{"a":1,"anidado":{"c":3,"d":4},"b":2,"lista":[{"x":1,"y":2},{"x":3,"y":4}]}', "utf8")
      .digest("hex");
    expect(sellos).toHaveLength(3);
    expect(sellos[0]).toMatchObject({
      conexionId: "conexion-123",
      claveIdempotencia: "clave-estable-1",
      huellaPayload: huellaEsperada,
    });
    expect(sellos[0]!.huellaPayload).toMatch(/^[0-9a-f]{64}$/);
    expect(sellos[1]!.huellaPayload).toBe(sellos[0]!.huellaPayload);
    expect(sellos[2]!.huellaPayload).not.toBe(sellos[0]!.huellaPayload);
    expect(sellos[0]!.correlacion).toMatch(UUID_RE);
    expect(sellos[1]!.correlacion).toMatch(UUID_RE);
    expect(sellos[1]!.correlacion).not.toBe(sellos[0]!.correlacion);
  });

  it("en el exito no audita en el registrador, devuelve {...resultado, repetida} y no loguea entrada ni sello", async () => {
    const consolaLog = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const consolaError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const auditar = vi.fn<AuditarMcp>().mockResolvedValue(true);
    const ejecutar = vi.fn<TipoEjecutar>().mockResolvedValue({
      resultado: { ok: true, valor: 7 },
      repetida: true,
    });
    const { registrar, registradas, actorMcp } = montar({ auditar });
    registrar(herramienta({ ejecutar }));

    const resultado = await registradas[0]!.handler({ claveIdempotencia: "clave-valida-1", valor: 7 });

    expect(resultado.isError).toBeUndefined();
    expect(resultado.structuredContent).toEqual({ ok: true, valor: 7, repetida: true });
    expect(JSON.parse(textoDe(resultado)) as unknown).toEqual({ ok: true, valor: 7, repetida: true });
    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(ejecutar.mock.calls[0]?.[0]).toBe(actorMcp.actor);
    expect(ejecutar.mock.calls[0]?.[1]).toMatchObject({ claveIdempotencia: "clave-valida-1", valor: 7 });
    expect(ejecutar.mock.calls[0]?.[2]).toMatchObject({
      conexionId: "conexion-123",
      claveIdempotencia: "clave-valida-1",
    });
    expect(ejecutar.mock.calls[0]?.[2]?.correlacion).toMatch(UUID_RE);
    expect(auditar).not.toHaveBeenCalled();
    expect(consolaLog).not.toHaveBeenCalled();
    expect(consolaError).not.toHaveBeenCalled();
  });

  it("con clave de idempotencia invalida no ejecuta, devuelve el error generico y audita ERROR_INTERNO con correlacion", async () => {
    const clavesInvalidas = [
      "",
      "corta",
      "1234567",
      "-clave-larga-1",
      "con espacio-1",
      "clave$invalida1",
      "con-tilde-á-123",
      "a".repeat(129),
    ];
    for (const claveIdempotencia of clavesInvalidas) {
      const auditar = vi.fn<AuditarMcp>().mockResolvedValue(true);
      const ejecutar = vi.fn(async (): Promise<RespuestaEjecucion> => ({
        resultado: { ok: true, valor: 1 },
        repetida: false,
      }));
      const { registrar, registradas } = montar({ auditar });
      registrar(herramienta({ ejecutar }));

      const resultado = await registradas[0]!.handler({ claveIdempotencia, valor: 1 });

      expect(resultado.isError, claveIdempotencia).toBe(true);
      expect(textoDe(resultado), claveIdempotencia).toBe(ERROR_GENERICO);
      expect(ejecutar, claveIdempotencia).not.toHaveBeenCalled();
      expect(auditar, claveIdempotencia).toHaveBeenCalledTimes(1);
      expect(auditar.mock.calls[0]?.[0], claveIdempotencia).toBe("escribir_algo");
      expect(auditar.mock.calls[0]?.[1], claveIdempotencia).toBe("ERROR_INTERNO");
      expect(auditar.mock.calls[0]?.[2], claveIdempotencia).toMatch(UUID_RE);
    }

    // Los limites validos (8 y 128 caracteres en total) si ejecutan.
    for (const claveIdempotencia of ["a1234567", "a".repeat(128)]) {
      const ejecutar = vi.fn(async (): Promise<RespuestaEjecucion> => ({
        resultado: { ok: true, valor: 1 },
        repetida: false,
      }));
      const { registrar, registradas } = montar();
      registrar(herramienta({ ejecutar }));

      const resultado = await registradas[0]!.handler({ claveIdempotencia, valor: 1 });

      expect(resultado.isError, claveIdempotencia).toBeUndefined();
      expect(ejecutar, claveIdempotencia).toHaveBeenCalledTimes(1);
    }
  });

  it("si un callback previo falla o el payload no es canonizable, no ejecuta y audita ERROR_INTERNO generico", async () => {
    const circular: Record<string, unknown> = {};
    circular["self"] = circular;
    const casos: { nombre: string; opciones: OpcionesHerramienta }[] = [
      {
        nombre: "claveIdempotencia lanza",
        opciones: {
          claveIdempotencia: () => {
            throw new Error("detalle privado de la clave");
          },
        },
      },
      {
        nombre: "claveIdempotencia no es string",
        opciones: { claveIdempotencia: () => 12345678 as unknown as string },
      },
      {
        nombre: "payloadCanonico lanza",
        opciones: {
          payloadCanonico: () => {
            throw new Error("detalle privado del payload");
          },
        },
      },
      { nombre: "payload circular", opciones: { payloadCanonico: () => circular } },
      { nombre: "payload con bigint", opciones: { payloadCanonico: () => ({ cantidad: 10n }) } },
      {
        nombre: "autorizada lanza",
        opciones: {
          autorizada: () => {
            throw new Error("detalle privado de autorizacion");
          },
        },
      },
    ];

    for (const caso of casos) {
      const auditar = vi.fn<AuditarMcp>().mockResolvedValue(true);
      const ejecutar = vi.fn(async (): Promise<RespuestaEjecucion> => ({
        resultado: { ok: true, valor: 1 },
        repetida: false,
      }));
      const { registrar, registradas } = montar({ auditar });
      registrar(herramienta({ ...caso.opciones, ejecutar }));

      const resultado = await registradas[0]!.handler({ claveIdempotencia: "clave-valida-1", valor: 1 });

      expect(resultado.isError, caso.nombre).toBe(true);
      expect(textoDe(resultado), caso.nombre).toBe(ERROR_GENERICO);
      expect(textoDe(resultado), caso.nombre).not.toContain("detalle privado");
      expect(ejecutar, caso.nombre).not.toHaveBeenCalled();
      expect(auditar, caso.nombre).toHaveBeenCalledTimes(1);
      expect(auditar.mock.calls[0]?.[1], caso.nombre).toBe("ERROR_INTERNO");
      expect(auditar.mock.calls[0]?.[2], caso.nombre).toMatch(UUID_RE);
    }
  });

  // Decision TK-89 documentada: las invocaciones denegadas por anuncio (herramienta
  // deshabilitada) devuelven AUT-SIN-PERMISO sin ejecutar y sin auditar.
  it("sin autorizacion devuelve AUT-SIN-PERMISO sin ejecutar ni auditar (las denegadas por anuncio no auditan)", async () => {
    const auditar = vi.fn<AuditarMcp>().mockResolvedValue(true);
    const ejecutar = vi.fn(async (): Promise<RespuestaEjecucion> => ({
      resultado: { ok: true, valor: 1 },
      repetida: false,
    }));
    const { registrar, registradas } = montar({ auditar });
    registrar(herramienta({ autorizada: () => false, ejecutar }));

    const resultado = await registradas[0]!.handler({ claveIdempotencia: "clave-valida-1", valor: 1 });

    expect(resultado.isError).toBe(true);
    expect(textoDe(resultado)).toBe("AUT-SIN-PERMISO");
    expect(ejecutar).not.toHaveBeenCalled();
    expect(auditar).not.toHaveBeenCalled();
  });

  it("con puedeEscribir false la invocacion directa tampoco ejecuta ni audita, aunque autorizada sea true", async () => {
    const auditar = vi.fn<AuditarMcp>().mockResolvedValue(true);
    const ejecutar = vi.fn(async (): Promise<RespuestaEjecucion> => ({
      resultado: { ok: true, valor: 1 },
      repetida: false,
    }));
    const { registrar, registradas } = montar({
      auditar,
      actorMcp: { actor: unUsuario(), conexionId: "conexion-123", puedeEscribir: false },
    });
    registrar(herramienta({ autorizada: () => true, ejecutar }));

    const resultado = await registradas[0]!.handler({ claveIdempotencia: "clave-valida-1", valor: 1 });

    expect(resultado.isError).toBe(true);
    expect(textoDe(resultado)).toBe("AUT-SIN-PERMISO");
    expect(ejecutar).not.toHaveBeenCalled();
    expect(auditar).not.toHaveBeenCalled();
  });

  it("ante DomainError audita el codigo best-effort con la correlacion del sello y devuelve el codigo", async () => {
    const sellos: SelloEscrituraMcp[] = [];
    const auditar = vi.fn<AuditarMcp>().mockResolvedValue(true);
    const ejecutar = vi.fn(async (
      _actor: ContextoUsuario,
      _entrada: EntradaEscritura,
      sello: SelloEscrituraMcp,
    ): Promise<RespuestaEjecucion> => {
      sellos.push(sello);
      throw new DomainError("PRUEBA-CODIGO-DOMINIO");
    });
    const { registrar, registradas } = montar({ auditar });
    registrar(herramienta({ ejecutar }));

    const resultado = await registradas[0]!.handler({ claveIdempotencia: "clave-valida-1", valor: 1 });

    expect(resultado.isError).toBe(true);
    expect(textoDe(resultado)).toBe("PRUEBA-CODIGO-DOMINIO");
    expect(auditar).toHaveBeenCalledTimes(1);
    expect(auditar).toHaveBeenCalledWith("escribir_algo", "PRUEBA-CODIGO-DOMINIO", sellos[0]?.correlacion);

    // Best-effort: si la auditoria misma falla, igual se devuelve el codigo de dominio.
    const auditarQueFalla = vi.fn(async (): Promise<boolean> => {
      throw new Error("auditoria caida");
    });
    const ejecutarQueFallaDominio = vi.fn(async (): Promise<RespuestaEjecucion> => {
      throw new DomainError("PRUEBA-CODIGO-DOMINIO");
    });
    const segundo = montar({ auditar: auditarQueFalla });
    segundo.registrar(herramienta({ ejecutar: ejecutarQueFallaDominio }));

    const resultadoBestEffort = await segundo.registradas[0]!.handler({
      claveIdempotencia: "clave-valida-1",
      valor: 1,
    });

    expect(resultadoBestEffort.isError).toBe(true);
    expect(textoDe(resultadoBestEffort)).toBe("PRUEBA-CODIGO-DOMINIO");
    expect(auditarQueFalla).toHaveBeenCalledTimes(1);
  });

  it("ante un error no DomainError devuelve el generico sin filtrar el detalle y audita ERROR_INTERNO", async () => {
    const sellos: SelloEscrituraMcp[] = [];
    const auditar = vi.fn<AuditarMcp>().mockResolvedValue(true);
    const ejecutar = vi.fn(async (
      _actor: ContextoUsuario,
      _entrada: EntradaEscritura,
      sello: SelloEscrituraMcp,
    ): Promise<RespuestaEjecucion> => {
      sellos.push(sello);
      throw new Error("detalle privado de la fuente interna");
    });
    const { registrar, registradas } = montar({ auditar });
    registrar(herramienta({ ejecutar }));

    const resultado = await registradas[0]!.handler({ claveIdempotencia: "clave-valida-1", valor: 1 });

    expect(resultado.isError).toBe(true);
    expect(textoDe(resultado)).toBe(ERROR_GENERICO);
    expect(textoDe(resultado)).not.toContain("detalle privado");
    expect(textoDe(resultado)).not.toContain("fuente interna");
    expect(auditar).toHaveBeenCalledTimes(1);
    expect(auditar).toHaveBeenCalledWith("escribir_algo", "ERROR_INTERNO", sellos[0]?.correlacion);
  });
});
