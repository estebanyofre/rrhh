import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import {
  alcancesVisibles,
  aprobarConsentimiento,
  cargarDetallesConsentimiento,
  datosConexionDesdeCliente,
  esAuthorizationIdValido,
  rechazarConsentimiento,
  validarRedirectContraBase,
  validarUriBaseRedirect,
  type ApiConsentimientoOAuth,
  type DetallesAutorizacionOAuth,
  type GestorConexionOAuthPropia,
} from "./FlujoConsentimientoOAuth";

/**
 * TK-85 · consentimiento OAuth del piloto MCP: los detalles y el destino
 * salen solo de Supabase Auth (nunca del formulario), la conexión propia se
 * crea/reautoriza ANTES del approve con solo `feriados:administrar` en
 * lectura, y si el approve falla no se revoca nada.
 */

const AUTHORIZATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const rrhh = unUsuario({ perfil: "RRHH" });

function detalles(overrides: Partial<DetallesAutorizacionOAuth> = {}): DetallesAutorizacionOAuth {
  return {
    authorization_id: AUTHORIZATION_ID,
    redirect_uri: "http://127.0.0.1:33445/callback",
    client: {
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      name: "Mi asistente MCP",
      uri: "https://asistente.example.com",
      logo_uri: "",
    },
    user: { id: rrhh.id, email: rrhh.email },
    scope: "openid profile",
    ...overrides,
  };
}

const api = {
  getAuthorizationDetails: vi.fn(),
  approveAuthorization: vi.fn(),
  denyAuthorization: vi.fn(),
} satisfies ApiConsentimientoOAuth;

const gestor = {
  autorizarOAuth: vi.fn(),
  // La decisión segura ante un approve fallido es no revocar: este espía
  // existe solo para probar que jamás se lo llama desde el flujo.
  revocar: vi.fn(),
} satisfies GestorConexionOAuthPropia & { revocar: ReturnType<typeof vi.fn> };

beforeEach(() => {
  vi.clearAllMocks();
  api.getAuthorizationDetails.mockResolvedValue({ data: detalles(), error: null });
  api.approveAuthorization.mockResolvedValue({
    data: { redirect_url: "http://127.0.0.1:33445/callback?code=codigo-uno&state=estado-uno" },
    error: null,
  });
  api.denyAuthorization.mockResolvedValue({
    data: { redirect_url: "http://127.0.0.1:33445/callback?error=access_denied&state=estado-uno" },
    error: null,
  });
  gestor.autorizarOAuth.mockResolvedValue("42");
  gestor.revocar.mockResolvedValue(undefined);
});

describe("TK-85 · carga de detalles oficiales", () => {
  it("admite clientes de registro dinámico sin URI ni logo", async () => {
    const datos = detalles({ client: { id: detalles().client.id, name: "Mi asistente" } });
    api.getAuthorizationDetails.mockResolvedValueOnce({ data: datos, error: null });
    await expect(cargarDetallesConsentimiento({ actor: rrhh, authorizationId: AUTHORIZATION_ID, api }))
      .resolves.toMatchObject({ tipo: "DETALLES", detalles: datos });
  });

  it("devuelve los detalles de Supabase para mostrar el consentimiento", async () => {
    const resultado = await cargarDetallesConsentimiento({
      actor: rrhh,
      authorizationId: AUTHORIZATION_ID,
      api,
    });

    expect(resultado.tipo).toBe("DETALLES");
    expect(api.getAuthorizationDetails).toHaveBeenCalledWith(AUTHORIZATION_ID);
  });

  it("con un authorization_id con path traversal ni siquiera llama a Supabase", async () => {
    expect(esAuthorizationIdValido("../../admin/oauth/clients")).toBe(false);
    const resultado = await cargarDetallesConsentimiento({
      actor: rrhh,
      authorizationId: "../../admin/oauth/clients",
      api,
    });

    expect(resultado).toEqual({ tipo: "ERROR", codigo: "invalida" });
    expect(api.getAuthorizationDetails).not.toHaveBeenCalled();
  });

  it("sin permiso, sin empresa o con otro usuario en los detalles no expone la autorización", async () => {
    const sinPermiso = unUsuario({ perfil: "JEFE_UNIDAD" });
    await expect(
      cargarDetallesConsentimiento({ actor: sinPermiso, authorizationId: AUTHORIZATION_ID, api }),
    ).resolves.toEqual({ tipo: "ERROR", codigo: "sin-permiso" });
    expect(api.getAuthorizationDetails).not.toHaveBeenCalled();

    const sinEmpresa = unUsuario({ perfil: "RRHH", empresaId: null });
    await expect(
      cargarDetallesConsentimiento({ actor: sinEmpresa, authorizationId: AUTHORIZATION_ID, api }),
    ).resolves.toEqual({ tipo: "ERROR", codigo: "sin-empresa" });

    api.getAuthorizationDetails.mockResolvedValue({
      data: detalles({ user: { id: "00000000-0000-4000-8000-000000000099", email: "otro@prueba.local" } }),
      error: null,
    });
    await expect(
      cargarDetallesConsentimiento({ actor: rrhh, authorizationId: AUTHORIZATION_ID, api }),
    ).resolves.toEqual({ tipo: "ERROR", codigo: "generica" });
  });

  it("si Supabase ya tenía el consentimiento, valida el redirect oficial antes de redirigir", async () => {
    api.getAuthorizationDetails.mockResolvedValue({
      data: { redirect_url: "http://127.0.0.1:33445/callback?code=previo&state=s" },
      error: null,
    });
    await expect(
      cargarDetallesConsentimiento({ actor: rrhh, authorizationId: AUTHORIZATION_ID, api }),
    ).resolves.toEqual({ tipo: "REDIRECCION", url: "http://127.0.0.1:33445/callback?code=previo&state=s" });

    api.getAuthorizationDetails.mockResolvedValue({
      data: { redirect_url: "javascript:alert(1)" },
      error: null,
    });
    await expect(
      cargarDetallesConsentimiento({ actor: rrhh, authorizationId: AUTHORIZATION_ID, api }),
    ).resolves.toEqual({ tipo: "ERROR", codigo: "generica" });
  });

  it("rechaza bases de redirect no confiables: query, credenciales, http no loopback", () => {
    expect(validarUriBaseRedirect("https://app.example.com/callback?code=x")).toBeNull();
    expect(validarUriBaseRedirect("https://usuario:secreto@app.example.com/callback")).toBeNull();
    expect(validarUriBaseRedirect("http://app.example.com/callback")).toBeNull();
    expect(validarUriBaseRedirect("http://127.0.0.1:33445/callback")).toBe(
      "http://127.0.0.1:33445/callback",
    );
    expect(validarUriBaseRedirect("https://app.example.com/callback/")).toBe(
      "https://app.example.com/callback/",
    );
  });

  it("el redirect completo solo vale contra la base exacta (origen y ruta)", () => {
    const base = "https://app.example.com/callback";
    expect(validarRedirectContraBase("https://app.example.com/callback?code=x", base)).toBe(
      "https://app.example.com/callback?code=x",
    );
    expect(validarRedirectContraBase("https://evil.example.com/callback?code=x", base)).toBeNull();
    expect(validarRedirectContraBase("https://app.example.com/otro?code=x", base)).toBeNull();
    expect(validarRedirectContraBase("https://app.example.com.evil.com/callback?code=x", base)).toBeNull();
    expect(validarRedirectContraBase("/callback?code=x", base)).toBeNull();
  });

  it("deriva nombre e integración acotados del cliente oficial y alcances visibles sanos", () => {
    expect(datosConexionDesdeCliente({
      id: "c",
      name: `  ${"x".repeat(200)}  `,
      uri: "https://asistente.example.com/aplicacion",
      logo_uri: "",
    })).toEqual({
      nombre: "x".repeat(120),
      integracion: "asistente.example.com",
      permisos: ["feriados:administrar"],
      escritura: false,
      expiraEn: null,
    });
    expect(datosConexionDesdeCliente({ id: "c", name: "\n\t", uri: "no-es-url", logo_uri: "" }).nombre).toBe(
      "Aplicación externa",
    );
    expect(alcancesVisibles("openid  profile\tuna-con-espacios")).toEqual([
      "openid",
      "profile",
      "una-con-espacios",
    ]);
    expect(alcancesVisibles("")).toEqual([]);
  });
});

describe("TK-85 · aprobación", () => {
  it("crea/reautoriza la conexión propia con el client_id oficial antes del approve y redirige al destino validado", async () => {
    const orden: string[] = [];
    gestor.autorizarOAuth.mockImplementation(async () => {
      orden.push("gestor");
      return "42";
    });
    api.approveAuthorization.mockImplementation(async () => {
      orden.push("approve");
      return {
        data: { redirect_url: "http://127.0.0.1:33445/callback?code=codigo-uno&state=estado-uno" },
        error: null,
      };
    });

    const resultado = await aprobarConsentimiento({
      actor: rrhh,
      authorizationId: AUTHORIZATION_ID,
      sesionWeb: SESSION_ID,
      api,
      gestor,
    });

    expect(resultado).toEqual({
      tipo: "REDIRECCION",
      url: "http://127.0.0.1:33445/callback?code=codigo-uno&state=estado-uno",
    });
    expect(orden).toEqual(["gestor", "approve"]);
    expect(gestor.autorizarOAuth).toHaveBeenCalledWith(rrhh, SESSION_ID, "cccccccc-cccc-4ccc-8ccc-cccccccccccc", {
      nombre: "Mi asistente MCP",
      integracion: "asistente.example.com",
      permisos: ["feriados:administrar"],
      escritura: false,
      expiraEn: null,
    });
    expect(api.approveAuthorization).toHaveBeenCalledWith(AUTHORIZATION_ID, { skipBrowserRedirect: true });
    expect(gestor.revocar).not.toHaveBeenCalled();
  });

  it("si el approve falla, no revoca la conexión previa válida: solo devuelve error reintentable", async () => {
    api.approveAuthorization.mockResolvedValue({
      data: null,
      error: { message: "detalle interno de Auth que no debe mostrarse" },
    });

    const resultado = await aprobarConsentimiento({
      actor: rrhh,
      authorizationId: AUTHORIZATION_ID,
      sesionWeb: SESSION_ID,
      api,
      gestor,
    });

    expect(resultado).toEqual({ tipo: "ERROR", codigo: "aprobacion" });
    expect(gestor.autorizarOAuth).toHaveBeenCalledTimes(1);
    expect(gestor.revocar).not.toHaveBeenCalled();
  });

  it("si el redirect del approve no coincide con la base oficial, no redirige a otro destino ni revoca", async () => {
    api.approveAuthorization.mockResolvedValue({
      data: { redirect_url: "https://evil.example.com/callback?code=robado" },
      error: null,
    });

    const resultado = await aprobarConsentimiento({
      actor: rrhh,
      authorizationId: AUTHORIZATION_ID,
      sesionWeb: SESSION_ID,
      api,
      gestor,
    });

    expect(resultado).toEqual({ tipo: "ERROR", codigo: "aprobacion" });
    expect(gestor.revocar).not.toHaveBeenCalled();
  });

  it("sin session_id web de claims no crea la conexión ni aprueba", async () => {
    const resultado = await aprobarConsentimiento({
      actor: rrhh,
      authorizationId: AUTHORIZATION_ID,
      sesionWeb: "no-es-una-sesion",
      api,
      gestor,
    });

    expect(resultado).toEqual({ tipo: "ERROR", codigo: "sesion-web" });
    expect(gestor.autorizarOAuth).not.toHaveBeenCalled();
    expect(api.approveAuthorization).not.toHaveBeenCalled();
    expect(api.getAuthorizationDetails).not.toHaveBeenCalled();
  });

  it("los errores estables de la conexión propia se traducen sin llamar al approve", async () => {
    gestor.autorizarOAuth.mockRejectedValue(new DomainError("MCP-SESION-NO-VERIFICADA"));

    const resultado = await aprobarConsentimiento({
      actor: rrhh,
      authorizationId: AUTHORIZATION_ID,
      sesionWeb: SESSION_ID,
      api,
      gestor,
    });

    expect(resultado).toEqual({ tipo: "ERROR", codigo: "sesion-web" });
    expect(api.approveAuthorization).not.toHaveBeenCalled();
  });

  it("sin permiso no toca ni Supabase ni la base", async () => {
    const sinPermiso = unUsuario({ perfil: "JEFE_UNIDAD" });
    await expect(
      aprobarConsentimiento({
        actor: sinPermiso,
        authorizationId: AUTHORIZATION_ID,
        sesionWeb: SESSION_ID,
        api,
        gestor,
      }),
    ).resolves.toEqual({ tipo: "ERROR", codigo: "sin-permiso" });
    expect(api.getAuthorizationDetails).not.toHaveBeenCalled();
    expect(gestor.autorizarOAuth).not.toHaveBeenCalled();
  });
});

describe("TK-85 · rechazo", () => {
  it("deniega en Supabase sin crear ninguna conexión propia y redirige al destino validado", async () => {
    const resultado = await rechazarConsentimiento({
      actor: rrhh,
      authorizationId: AUTHORIZATION_ID,
      api,
    });

    expect(resultado).toEqual({
      tipo: "REDIRECCION",
      url: "http://127.0.0.1:33445/callback?error=access_denied&state=estado-uno",
    });
    expect(gestor.autorizarOAuth).not.toHaveBeenCalled();
    expect(api.denyAuthorization).toHaveBeenCalledWith(AUTHORIZATION_ID, { skipBrowserRedirect: true });
    expect(api.approveAuthorization).not.toHaveBeenCalled();
  });

  it("si ya estaba consentido, rechazar no redirige el código de aprobación", async () => {
    api.getAuthorizationDetails.mockResolvedValue({
      data: { redirect_url: "http://127.0.0.1:33445/callback?code=previo&state=s" },
      error: null,
    });

    const resultado = await rechazarConsentimiento({
      actor: rrhh,
      authorizationId: AUTHORIZATION_ID,
      api,
    });

    expect(resultado).toEqual({ tipo: "ERROR", codigo: "generica" });
    expect(api.denyAuthorization).not.toHaveBeenCalled();
  });
});
