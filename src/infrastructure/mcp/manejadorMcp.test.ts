import { LATEST_PROTOCOL_VERSION } from "@modelcontextprotocol/sdk/types.js";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { empresaId } from "@/domain/shared/Ids";
import type { DiaCalendarioVista } from "@/application/liquidacion/CalendarioFeriados";
import { crearAutenticarPeticionMcp } from "./autenticarPeticionMcp";
import { resolverConfiguracionMcp } from "./configuracionMcp";
import { VerificadorTokenOAuthMcp } from "./tokenOAuthMcp";
import {
  crearManejadorMetadataMcp,
  crearManejadorMcp,
  type DependenciasManejadorMcp,
} from "./manejadorMcp";

const CONFIGURACION = resolverConfiguracionMcp({
  MCP_PUBLIC_URL: "https://mcp.rrhh.local/mcp",
  NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co",
})!;
const URL_MCP = CONFIGURACION.urlPublica;
const DESAFIO = 'Bearer resource_metadata="https://mcp.rrhh.local/.well-known/oauth-protected-resource/mcp"';

const actor = unUsuario({ permisos: ["feriados:administrar"] });
const DIAS: readonly DiaCalendarioVista[] = [
  { id: 7, fecha: "2026-01-01", nombre: "Año Nuevo", tipo: "FERIADO_NACIONAL", pagaSiNoTrabaja: false },
];

function preparar(extra: Partial<DependenciasManejadorMcp> = {}) {
  const autenticar = vi.fn(async (authorization: string | null) =>
    authorization === "Bearer token-ok" ? { actor, conexionId: "5", puedeEscribir: false } : null,
  );
  const consultarCalendarioFeriados = vi.fn().mockResolvedValue(DIAS);
  const admitir = vi.fn().mockResolvedValue(true);
  const auditar = vi.fn().mockResolvedValue(true);
  const manejar = crearManejadorMcp({
    obtenerConfiguracion: () => CONFIGURACION,
    autenticar,
    consultarCalendarioFeriados,
    admitir,
    auditar,
    ...extra,
  });
  return { manejar, autenticar, consultarCalendarioFeriados, admitir, auditar };
}

function peticion(
  cuerpo: Record<string, unknown>,
  opciones: { metodo?: string; encabezados?: Record<string, string> } = {},
): Request {
  return new Request(URL_MCP, {
    method: opciones.metodo ?? "POST",
    headers: {
      authorization: "Bearer token-ok",
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      "mcp-protocol-version": LATEST_PROTOCOL_VERSION,
      ...opciones.encabezados,
    },
    body: opciones.metodo === "GET" ? undefined : JSON.stringify(cuerpo),
  });
}

const INICIALIZAR = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: LATEST_PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: "prueba", version: "1" },
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("crearManejadorMcp (TK-85)", () => {
  it("rechaza una petición autenticada sobre el límite", async () => {
    const { manejar, admitir, consultarCalendarioFeriados } = preparar();
    admitir.mockResolvedValueOnce(false);
    const respuesta = await manejar(peticion(INICIALIZAR));
    expect(respuesta.status).toBe(429);
    expect(respuesta.headers.get("Retry-After")).toBe("60");
    expect(consultarCalendarioFeriados).not.toHaveBeenCalled();
  });
  it("inicializa sin sesión persistente: responde el handshake y ningún mcp-session-id", async () => {
    const { manejar, autenticar } = preparar();

    const respuesta = await manejar(peticion(INICIALIZAR));
    const cuerpo = (await respuesta.json()) as {
      result: { protocolVersion: string; serverInfo: { name: string } };
    };

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("mcp-session-id")).toBeNull();
    expect(cuerpo.result.protocolVersion).toBe(LATEST_PROTOCOL_VERSION);
    expect(cuerpo.result.serverInfo.name).toBe("rrhh-mcp");
    expect(autenticar).toHaveBeenCalledExactlyOnceWith("Bearer token-ok");
  });

  it("en peticiones separadas lista y llama la única herramienta sin reutilizar sesión", async () => {
    const { manejar, consultarCalendarioFeriados, auditar } = preparar();

    const listado = await (await manejar(peticion({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }))).json() as {
      result: { tools: { name: string }[] };
    };
    expect(listado.result.tools.map((tool) => tool.name)).toEqual([
      "consultar_calendario_feriados",
    ]);

    const respuesta = await manejar(
        peticion({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: {
            name: "consultar_calendario_feriados",
            arguments: { desde: "2026-01-01", hasta: "2026-01-31" },
          },
        }),
    );
    expect(respuesta.headers.get("Cache-Control")).toBe("private, no-store");
    const llamada = await respuesta.json() as { result: { structuredContent: { dias: readonly DiaCalendarioVista[] } } };
    expect(llamada.result.structuredContent).toEqual({ dias: DIAS });
    expect(auditar).toHaveBeenCalledExactlyOnceWith(
      { actor, conexionId: "5", puedeEscribir: false }, "consultar_calendario_feriados", "OK", expect.any(String),
    );
    expect(consultarCalendarioFeriados).toHaveBeenCalledExactlyOnceWith(
      actor,
      "2026-01-01",
      "2026-01-31",
    );
  });

  it("sin credencial válida responde 401 con el challenge resource_metadata y no filtra el token", async () => {
    const { manejar, consultarCalendarioFeriados } = preparar();
    const espiaError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const respuesta = await manejar(
      peticion(INICIALIZAR, { encabezados: { authorization: "Bearer secreto-prueba" } }),
    );
    const texto = await respuesta.text();

    expect(respuesta.status).toBe(401);
    expect(respuesta.headers.get("www-authenticate")).toBe(DESAFIO);
    expect(texto).not.toContain("secreto-prueba");
    expect(consultarCalendarioFeriados).not.toHaveBeenCalled();
    expect(espiaError).not.toHaveBeenCalled();
  });

  it("valida Origin si viene: el propio pasa y cualquier otro se rechaza antes de autenticar", async () => {
    const { manejar, autenticar } = preparar();

    const propio = await manejar(
      peticion(INICIALIZAR, { encabezados: { origin: "https://mcp.rrhh.local" } }),
    );
    expect(propio.status).toBe(200);
    autenticar.mockClear();

    for (const origin of ["https://evil.example", "null", "https://mcp.rrhh.local.evil.example"]) {
      const respuesta = await manejar(peticion(INICIALIZAR, { encabezados: { origin } }));
      expect(respuesta.status).toBe(403);
    }
    expect(autenticar).not.toHaveBeenCalled();
  });

  it("rechaza una versión de protocolo declarada en el encabezado que no soporta", async () => {
    const { manejar } = preparar();

    const respuesta = await manejar(
      peticion(
        { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
        { encabezados: { "mcp-protocol-version": "1999-01-01" } },
      ),
    );
    expect(respuesta.status).toBe(400);
  });

  it("exige el Accept del transporte Streamable HTTP (JSON y SSE): sin ambos es 406", async () => {
    const { manejar } = preparar();

    const respuesta = await manejar(
      peticion(
        { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
        { encabezados: { accept: "application/json" } },
      ),
    );
    expect(respuesta.status).toBe(406);
  });

  it("sin GET SSE persistente: GET autenticado es 405 y GET sin autenticar es 401", async () => {
    const { manejar, autenticar } = preparar();

    const autenticado = await manejar(peticion({}, { metodo: "GET" }));
    expect(autenticado.status).toBe(405);
    expect(autenticado.headers.get("allow")).toBe("POST");

    const anonimo = await manejar(
      peticion({}, { metodo: "GET", encabezados: { authorization: "" } }),
    );
    expect(anonimo.status).toBe(401);
    expect(anonimo.headers.get("www-authenticate")).toBe(DESAFIO);
    expect(autenticar).toHaveBeenCalledTimes(2);
  });

  it("con la configuración desactivada no expone el endpoint: 404 sin autenticar", async () => {
    const { manejar, autenticar } = preparar({ obtenerConfiguracion: () => null });

    expect((await manejar(peticion(INICIALIZAR))).status).toBe(404);
    expect(autenticar).not.toHaveBeenCalled();
  });

  it("si la autenticación falla por dentro responde el mismo 401 genérico, sin filtrar la fuente", async () => {
    const { manejar } = preparar({
      autenticar: vi.fn(async () => {
        throw new Error("detalle interno de la fuente de credenciales");
      }),
    });

    const respuesta = await manejar(peticion(INICIALIZAR));
    const texto = await respuesta.text();

    expect(respuesta.status).toBe(401);
    expect(respuesta.headers.get("www-authenticate")).toBe(DESAFIO);
    expect(texto).not.toContain("fuente de credenciales");
  });

  it("un actor autenticado sin el permiso no ve datos: la llamada no llega al caso de uso", async () => {
    const sinPermiso = unUsuario({ permisos: ["personal:leer"] });
    const { manejar, consultarCalendarioFeriados } = preparar({
      autenticar: vi.fn(async () => ({ actor: sinPermiso, conexionId: "5", puedeEscribir: false })),
    });

    const listado = await (await manejar(peticion({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }))).json() as {
      result: { tools: unknown[] };
    };
    expect(listado.result.tools).toEqual([]);

    const respuesta = await manejar(
      peticion({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "consultar_calendario_feriados",
          arguments: { desde: "2026-01-01", hasta: "2026-01-31" },
        },
      }),
    );
    const cuerpo = (await respuesta.json()) as {
      result?: { isError: boolean; content: { text: string }[] };
    };
    expect(respuesta.status).toBe(200);
    expect(cuerpo.result?.isError).toBe(true);
    expect(cuerpo.result?.content[0]?.text).toContain("consultar_calendario_feriados");
    expect(consultarCalendarioFeriados).not.toHaveBeenCalled();
  });

  it("un error de dominio del caso de uso llega como error de herramienta con su código", async () => {
    const { manejar } = preparar({
      consultarCalendarioFeriados: vi.fn(async () => {
        throw new DomainError("AUT-SIN-PERMISO");
      }),
    });

    const cuerpo = (await manejar(
      peticion({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "consultar_calendario_feriados",
          arguments: { desde: "2026-01-01", hasta: "2026-01-31" },
        },
      }),
    )).json() as Promise<{ result: { isError: boolean; content: { text: string }[] } }>;

    await expect(cuerpo).resolves.toMatchObject({
      result: { isError: true, content: [{ type: "text", text: "AUT-SIN-PERMISO" }] },
    });
  });
});

describe("crearManejadorMetadataMcp (TK-85, RFC 9728)", () => {
  it("publica el documento del recurso protegido sin exigir credencial", async () => {
    const manejarMetadata = crearManejadorMetadataMcp(() => CONFIGURACION);

    const respuesta = await manejarMetadata(
      new Request(`${CONFIGURACION.urlMetadata}`),
    );

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("content-type")).toContain("application/json");
    await expect(respuesta.json()).resolves.toEqual({
      resource: URL_MCP,
      authorization_servers: [CONFIGURACION.emisorSupabase],
      bearer_methods_supported: ["header"],
    });
  });

  it("desactivado responde 404 y otro método 405", async () => {
    const desactivado = crearManejadorMetadataMcp(() => null);
    expect((await desactivado(new Request(CONFIGURACION.urlMetadata))).status).toBe(404);

    const activo = crearManejadorMetadataMcp(() => CONFIGURACION);
    const otroMetodo = await activo(new Request(CONFIGURACION.urlMetadata, { method: "POST" }));
    expect(otroMetodo.status).toBe(405);
    expect(otroMetodo.headers.get("allow")).toBe("GET");
  });
});

describe("audiencia del recurso único a través del transporte (TK-85)", () => {
  const USUARIO_ID = "11111111-1111-4111-8111-111111111111";
  const SESSION_ID = "22222222-2222-4222-8222-222222222222";
  let clave: Awaited<ReturnType<typeof generateKeyPair>>;

  beforeAll(async () => {
    clave = await generateKeyPair("ES256");
  });

  async function firmar(audiencia: string): Promise<string> {
    const ahora = Math.floor(Date.now() / 1000);
    return new SignJWT({ client_id: "cliente-mcp", session_id: SESSION_ID, role: "authenticated" })
      .setProtectedHeader({ alg: "ES256", kid: "prueba", typ: "JWT" })
      .setIssuer(CONFIGURACION.emisorSupabase)
      .setAudience(audiencia)
      .setSubject(USUARIO_ID)
      .setIssuedAt(ahora - 30)
      .setExpirationTime(ahora + 300)
      .sign(clave.privateKey);
  }

  it("un JWT de otra audiencia recibe el challenge y nunca resuelve la conexión; el de la audiencia canónica inicializa", async () => {
    const publicaJwk = await exportJWK(clave.publicKey);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ keys: [{ ...publicaJwk, kid: "prueba", use: "sig", alg: "ES256" }] }), {
          status: 200,
          headers: { "content-type": "application/jwk-set+json" },
        }),
      ),
    );

    const identidadActor = unUsuario({ id: USUARIO_ID, permisos: ["feriados:administrar"] });
    const buscarOAuth = vi.fn().mockResolvedValue({
      id: "5",
      evidenciaTeniaFactor: false,
      usuarioId: identidadActor.id,
      empresaId: empresaId(1),
      tipo: "OAUTH" as const,
      permisos: new Set(["feriados:administrar"] as const),
      escritura: false,
      revocada: false,
      venceEnMs: null,
    });
    const verificador = new VerificadorTokenOAuthMcp({
      emisorSupabase: CONFIGURACION.emisorSupabase,
      audienciaCanonico: CONFIGURACION.urlPublica,
    });
    const autenticarPeticion = crearAutenticarPeticionMcp({
      verificar: (token) => verificador.verificar(token),
      buscarClave: vi.fn().mockResolvedValue(null),
      buscarOAuth,
      cargarIdentidad: vi.fn().mockResolvedValue({
        contexto: identidadActor,
        activo: true,
        perfilActivo: true,
      }),
    });
    const { manejar } = preparar({
      autenticar: (authorization) => autenticarPeticion(authorization, "LECTURA"),
    });

    const ajena = await manejar(
      peticion(INICIALIZAR, {
        encabezados: { authorization: `Bearer ${await firmar("https://mcp.rrhh.local/otro")}` },
      }),
    );
    expect(ajena.status).toBe(401);
    expect(ajena.headers.get("www-authenticate")).toBe(DESAFIO);
    expect(buscarOAuth).not.toHaveBeenCalled();

    const propia = await manejar(
      peticion(INICIALIZAR, {
        encabezados: { authorization: `Bearer ${await firmar(CONFIGURACION.urlPublica)}` },
      }),
    );
    expect(propia.status).toBe(200);
    expect(buscarOAuth).toHaveBeenCalledTimes(1);
  });
});
