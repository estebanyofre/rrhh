import {
  SignJWT,
  exportJWK,
  generateKeyPair,
  generateSecret,
  type JWK,
  type KeyObject,
  type CryptoKey,
} from "jose";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  VerificadorTokenOAuthMcp,
  type ConfiguracionVerificadorTokenOAuthMcp,
} from "./tokenOAuthMcp";

const EMISOR = "https://proyecto.supabase.co/auth/v1";
const AUDIENCIA = "https://mcp.rrhh.local/mcp";
const USUARIO_ID = "11111111-1111-4111-8111-111111111111";
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const CLIENTE_ID = "cliente-mcp-uno";
const AHORA = new Date("2026-12-13T12:00:00.000Z");
const AHORA_SEG = Math.floor(AHORA.getTime() / 1000);

interface ClavePrueba {
  alg: string;
  kid: string;
  privada: CryptoKey | KeyObject | Uint8Array;
  publicaJwk: JWK;
}

let claveEs256: ClavePrueba;
let claveRs256: ClavePrueba;
let claveEs384: ClavePrueba;
let claveAjena: ClavePrueba;

async function crearClave(alg: string, kid: string): Promise<ClavePrueba> {
  const { privateKey, publicKey } = await generateKeyPair(alg);
  const publicaJwk = await exportJWK(publicKey);
  return {
    alg,
    kid,
    privada: privateKey,
    publicaJwk: { ...publicaJwk, kid, use: "sig", alg },
  };
}

beforeAll(async () => {
  claveEs256 = await crearClave("ES256", "clave-es256-prueba");
  claveRs256 = await crearClave("RS256", "clave-rs256-prueba");
  claveEs384 = await crearClave("ES384", "clave-es384-prueba");
  claveAjena = await crearClave("ES256", "clave-ajena");
});

const urlsPedidas: string[] = [];

function instalarJwks(claves: ClavePrueba[], estado = 200): void {
  urlsPedidas.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: unknown) => {
      urlsPedidas.push(String(entrada));
      return new Response(JSON.stringify({ keys: claves.map((clave) => clave.publicaJwk) }), {
        status: estado,
        headers: { "content-type": "application/jwk-set+json" },
      });
    }),
  );
}

function crearVerificador(
  extra: Partial<ConfiguracionVerificadorTokenOAuthMcp> = {},
): VerificadorTokenOAuthMcp {
  return new VerificadorTokenOAuthMcp({
    emisorSupabase: EMISOR,
    audienciaCanonico: AUDIENCIA,
    obtenerFechaActual: () => new Date(AHORA),
    ...extra,
  });
}

interface OpcionesFirma {
  clave?: ClavePrueba;
  alg?: string;
  kid?: string;
  payload?: Record<string, unknown>;
  iss?: string;
  aud?: string | string[];
  sub?: unknown;
  omitirSub?: boolean;
  exp?: number | "omitir";
  iat?: number;
  nbf?: number;
}

async function firmar(opciones: OpcionesFirma = {}): Promise<string> {
  const clave = opciones.clave ?? claveEs256;
  const payload: Record<string, unknown> = {
    client_id: CLIENTE_ID,
    session_id: SESSION_ID,
    role: "authenticated",
    ...opciones.payload,
  };
  if (opciones.sub !== undefined) payload.sub = opciones.sub;
  const jwt = new SignJWT(payload)
    .setProtectedHeader({
      alg: opciones.alg ?? clave.alg,
      kid: opciones.kid ?? clave.kid,
      typ: "JWT",
    })
    .setIssuer(opciones.iss ?? EMISOR)
    .setAudience(opciones.aud ?? AUDIENCIA)
    .setIssuedAt(opciones.iat ?? AHORA_SEG - 30);
  if (opciones.exp !== "omitir") jwt.setExpirationTime(opciones.exp ?? AHORA_SEG + 300);
  if (opciones.nbf !== undefined) jwt.setNotBefore(opciones.nbf);
  if (opciones.sub !== undefined) jwt.setSubject(String(opciones.sub));
  else if (!opciones.omitirSub) jwt.setSubject(USUARIO_ID);
  return jwt.sign(clave.privada);
}

beforeEach(() => {
  instalarJwks([claveEs256, claveRs256, claveEs384]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("VerificadorTokenOAuthMcp (TK-85)", () => {
  it("acepta un token ES256 con firma real y devuelve solo usuario, cliente y sesión", async () => {
    const token = await firmar();

    await expect(crearVerificador().verificar(token)).resolves.toEqual({
      usuarioId: USUARIO_ID,
      clientId: CLIENTE_ID,
      sessionId: SESSION_ID,
    });
    // El JWKS se deriva del emisor Supabase de configuración, nunca del Host.
    expect(urlsPedidas).toEqual([`${EMISOR}/.well-known/jwks.json`]);
  });

  it("acepta un token RS256 con firma real", async () => {
    const token = await firmar({ clave: claveRs256 });

    await expect(crearVerificador().verificar(token)).resolves.toEqual({
      usuarioId: USUARIO_ID,
      clientId: CLIENTE_ID,
      sessionId: SESSION_ID,
    });
  });

  it("normaliza la barra final del emisor al derivar el JWKS y al exigir iss", async () => {
    const token = await firmar();

    await expect(
      crearVerificador({ emisorSupabase: `${EMISOR}/` }).verificar(token),
    ).resolves.toMatchObject({ usuarioId: USUARIO_ID });
    expect(urlsPedidas).toEqual([`${EMISOR}/.well-known/jwks.json`]);
  });

  it("rechaza tokens vencidos, sin exp y aún no vigentes", async () => {
    const verificador = crearVerificador();

    await expect(verificador.verificar(await firmar({ exp: AHORA_SEG - 1 }))).resolves.toBeNull();
    await expect(verificador.verificar(await firmar({ exp: "omitir" }))).resolves.toBeNull();
    await expect(
      verificador.verificar(await firmar({ nbf: AHORA_SEG + 300 })),
    ).resolves.toBeNull();
  });

  it("rechaza otro emisor y otra audiencia", async () => {
    const verificador = crearVerificador();

    await expect(
      verificador.verificar(await firmar({ iss: "https://otro.supabase.co/auth/v1" })),
    ).resolves.toBeNull();
    await expect(
      verificador.verificar(await firmar({ aud: "https://mcp.rrhh.local/otro-recurso" })),
    ).resolves.toBeNull();
    await expect(verificador.verificar(await firmar({ aud: "authenticated" }))).resolves.toBeNull();
  });

  it("exige la audiencia exacta y exclusiva: un arreglo que la contiene no alcanza", async () => {
    const verificador = crearVerificador();

    await expect(
      verificador.verificar(await firmar({ aud: [AUDIENCIA, "https://otra.example/mcp"] })),
    ).resolves.toBeNull();
    await expect(verificador.verificar(await firmar({ aud: [AUDIENCIA] }))).resolves.toBeNull();
  });

  it("rechaza algoritmos simétricos y asimétricos fuera de ES256/RS256", async () => {
    const secreto = await generateSecret("HS256");
    const tokenHmac = await new SignJWT({
      client_id: CLIENTE_ID,
      session_id: SESSION_ID,
    })
      .setProtectedHeader({ alg: "HS256", kid: claveEs256.kid, typ: "JWT" })
      .setIssuer(EMISOR)
      .setAudience(AUDIENCIA)
      .setSubject(USUARIO_ID)
      .setIssuedAt(AHORA_SEG - 30)
      .setExpirationTime(AHORA_SEG + 300)
      .sign(secreto);

    await expect(crearVerificador().verificar(tokenHmac)).resolves.toBeNull();
    await expect(
      crearVerificador().verificar(await firmar({ clave: claveEs384 })),
    ).resolves.toBeNull();
  });

  it("rechaza firmas de una clave ajena al JWKS y payloads alterados tras firmar", async () => {
    const verificador = crearVerificador();

    await expect(
      verificador.verificar(await firmar({ clave: claveAjena })),
    ).resolves.toBeNull();

    const valido = await firmar();
    const [encabezado, , firma] = valido.split(".");
    const payloadAlterado = Buffer.from(
      JSON.stringify({
        sub: USUARIO_ID,
        iss: EMISOR,
        aud: AUDIENCIA,
        exp: AHORA_SEG + 300,
        iat: AHORA_SEG - 30,
        client_id: "otro-cliente",
        session_id: SESSION_ID,
      }),
    ).toString("base64url");
    await expect(verificador.verificar(`${encabezado}.${payloadAlterado}.${firma}`)).resolves.toBeNull();
  });

  it("rechaza sub ausente o no UUID y session_id ausente o no UUID", async () => {
    const verificador = crearVerificador();

    await expect(verificador.verificar(await firmar({ sub: "no-es-uuid" }))).resolves.toBeNull();
    await expect(verificador.verificar(await firmar({ omitirSub: true }))).resolves.toBeNull();
    await expect(
      verificador.verificar(await firmar({ payload: { session_id: undefined } })),
    ).resolves.toBeNull();
    await expect(
      verificador.verificar(await firmar({ payload: { session_id: "tampoco-uuid" } })),
    ).resolves.toBeNull();
    await expect(
      verificador.verificar(await firmar({ payload: { session_id: 123 } })),
    ).resolves.toBeNull();
  });

  it("rechaza client_id ausente, vacío, con espacios extremos o no textual", async () => {
    const verificador = crearVerificador();

    for (const payload of [
      { client_id: undefined },
      { client_id: "" },
      { client_id: "   " },
      { client_id: ` ${CLIENTE_ID} ` },
      { client_id: "cliente con espacios" },
      { client_id: 123 },
    ]) {
      await expect(verificador.verificar(await firmar({ payload }))).resolves.toBeNull();
    }
  });

  it("falla cerrado ante entradas que no son un JWT compacto", async () => {
    const verificador = crearVerificador();

    for (const entrada of ["", "abc", "a.b.c", "aa.bb.cc", 123, null, undefined, {}, []]) {
      await expect(verificador.verificar(entrada as never)).resolves.toBeNull();
    }
    const valido = await firmar();
    await expect(verificador.verificar(` ${valido} `)).resolves.toBeNull();
    await expect(verificador.verificar(`${valido}\n`)).resolves.toBeNull();
  });

  it("aplica la tolerancia de reloj configurada y falla cerrado con un reloj inválido", async () => {
    const conTolerancia = crearVerificador({ toleranciaRelojSegundos: 60 });

    await expect(
      conTolerancia.verificar(await firmar({ exp: AHORA_SEG - 30 })),
    ).resolves.toMatchObject({ usuarioId: USUARIO_ID });
    await expect(conTolerancia.verificar(await firmar({ exp: AHORA_SEG - 120 }))).resolves.toBeNull();
    await expect(
      crearVerificador({ obtenerFechaActual: () => new Date(Number.NaN) }).verificar(await firmar()),
    ).resolves.toBeNull();
  });

  it("falla cerrado si el JWKS confiable no responde 200", async () => {
    instalarJwks([claveEs256], 500);

    await expect(crearVerificador().verificar(await firmar())).resolves.toBeNull();
  });

  it("no registra ni devuelve el token crudo", async () => {
    const espiaLog = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const espiaWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const espiaError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const token = await firmar();
    const resultado = await crearVerificador().verificar(token);
    await crearVerificador().verificar(await firmar({ exp: AHORA_SEG - 10 }));

    expect(JSON.stringify(resultado)).not.toContain(token);
    for (const espia of [espiaLog, espiaWarn, espiaError]) {
      expect(espia).not.toHaveBeenCalled();
    }
  });

  it("rechaza configuración insegura o no canónica al construir", () => {
    const base: ConfiguracionVerificadorTokenOAuthMcp = {
      emisorSupabase: EMISOR,
      audienciaCanonico: AUDIENCIA,
    };

    for (const config of [
      { ...base, emisorSupabase: "http://proyecto.supabase.co/auth/v1" },
      { ...base, emisorSupabase: "https://proyecto.supabase.co/?x=1" },
      { ...base, emisorSupabase: "https://proyecto.supabase.co/auth/v1#fragmento" },
      { ...base, emisorSupabase: "https://proyecto.supabase.co/otra-ruta" },
      { ...base, emisorSupabase: "no-es-url" },
      { ...base, audienciaCanonico: "" },
      { ...base, audienciaCanonico: "   " },
      { ...base, audienciaCanonico: "no-es-url" },
      { ...base, audienciaCanonico: "http://mcp.rrhh.local/mcp" },
      { ...base, audienciaCanonico: `${AUDIENCIA}?empresa=1` },
      { ...base, toleranciaRelojSegundos: -1 },
    ]) {
      expect(() => new VerificadorTokenOAuthMcp(config)).toThrow(Error);
    }
  });
});
