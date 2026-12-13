import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { aprobarAutorizacion, rechazarAutorizacion } from "./acciones";

/**
 * TK-85 · acciones del consentimiento OAuth: del formulario solo vale el
 * `authorization_id`; cliente, destino y sesión salen de Supabase y del
 * contexto vía el contenedor. Aprobar crea la conexión propia antes del
 * approve y, si este falla, no revoca nada.
 */

const AUTHORIZATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const rrhh = unUsuario({ perfil: "RRHH" });

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  detalleSesion: vi.fn(),
  consentimientoOAuth: vi.fn(),
  getAuthorizationDetails: vi.fn(),
  approveAuthorization: vi.fn(),
  denyAuthorization: vi.fn(),
  autorizarOAuth: vi.fn(),
  revocar: vi.fn(),
  configuracion: vi.fn(),
}));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({
    sesion: { actual: mocks.actual, detalle: mocks.detalleSesion },
    conexionesMcp: {
      configuracion: mocks.configuracion,
      autorizarOAuth: mocks.autorizarOAuth,
      revocar: mocks.revocar,
      consentimientoOAuth: mocks.consentimientoOAuth,
    },
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

function formulario(datos: Record<string, string>): FormData {
  const form = new FormData();
  for (const [campo, valor] of Object.entries(datos)) form.set(campo, valor);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(rrhh);
  mocks.configuracion.mockReturnValue({
    urlPublica: "https://mcp.rrhh.local/mcp",
    emisorSupabase: "https://proyecto.supabase.co/auth/v1",
    urlMetadata: "https://mcp.rrhh.local/.well-known/oauth-protected-resource/mcp",
  });
  mocks.consentimientoOAuth.mockResolvedValue({
    getAuthorizationDetails: mocks.getAuthorizationDetails,
    approveAuthorization: mocks.approveAuthorization,
    denyAuthorization: mocks.denyAuthorization,
  });
  mocks.detalleSesion.mockResolvedValue({ usuarioId: rrhh.id, sessionId: SESSION_ID, esAal2: true });
  mocks.getAuthorizationDetails.mockResolvedValue({
    data: {
      authorization_id: AUTHORIZATION_ID,
      redirect_uri: "http://127.0.0.1:33445/callback",
      client: {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        name: "Mi asistente MCP",
        uri: "https://asistente.example.com",
        logo_uri: "",
      },
      user: { id: rrhh.id, email: rrhh.email },
      scope: "openid",
    },
    error: null,
  });
  mocks.approveAuthorization.mockResolvedValue({
    data: { redirect_url: "http://127.0.0.1:33445/callback?code=codigo-uno&state=estado-uno" },
    error: null,
  });
  mocks.denyAuthorization.mockResolvedValue({
    data: { redirect_url: "http://127.0.0.1:33445/callback?error=access_denied&state=estado-uno" },
    error: null,
  });
  mocks.autorizarOAuth.mockResolvedValue("42");
  mocks.revocar.mockResolvedValue(undefined);
});

it("TK-85: aprobar usa el cliente y el destino oficiales de Supabase e ignora client_id/redirect_uri del formulario", async () => {
  const orden: string[] = [];
  mocks.autorizarOAuth.mockImplementation(async () => {
    orden.push("gestor");
    return "42";
  });
  mocks.approveAuthorization.mockImplementation(async () => {
    orden.push("approve");
    return {
      data: { redirect_url: "http://127.0.0.1:33445/callback?code=codigo-uno&state=estado-uno" },
      error: null,
    };
  });

  await expect(
    aprobarAutorizacion(
      formulario({
        authorization_id: AUTHORIZATION_ID,
        // Intentos del formulario que la acción nunca debe tomar:
        client_id: "99999999-9999-4999-8999-999999999999",
        redirect_uri: "https://evil.example.com/callback",
        session_id: "99999999-9999-4999-8999-999999999999",
        permisos: "personal:leer",
        escritura: "true",
      }),
    ),
  ).rejects.toThrowError(
    "redirect:http://127.0.0.1:33445/callback?code=codigo-uno&state=estado-uno",
  );

  expect(orden).toEqual(["gestor", "approve"]);
  expect(mocks.autorizarOAuth).toHaveBeenCalledWith(rrhh, SESSION_ID, "cccccccc-cccc-4ccc-8ccc-cccccccccccc", {
    nombre: "Mi asistente MCP",
    integracion: "asistente.example.com",
    permisos: ["feriados:administrar"],
    escritura: false,
    expiraEn: null,
  });
  expect(mocks.approveAuthorization).toHaveBeenCalledWith(AUTHORIZATION_ID, { skipBrowserRedirect: true });
  expect(mocks.revocar).not.toHaveBeenCalled();
});

it("TK-85: si el approve falla vuelve con error reintentable y no revoca la conexión previa válida", async () => {
  mocks.approveAuthorization.mockResolvedValue({
    data: null,
    error: { message: "detalle interno de Auth" },
  });

  await expect(
    aprobarAutorizacion(formulario({ authorization_id: AUTHORIZATION_ID })),
  ).rejects.toThrowError(`redirect:/oauth/consent?authorization_id=${AUTHORIZATION_ID}&error=aprobacion`);

  expect(mocks.autorizarOAuth).toHaveBeenCalledTimes(1);
  expect(mocks.revocar).not.toHaveBeenCalled();
});

it("TK-85: un approve cuyo redirect no coincide con la base oficial no sale del sitio ni revoca", async () => {
  mocks.approveAuthorization.mockResolvedValue({
    data: { redirect_url: "https://evil.example.com/callback?code=robado" },
    error: null,
  });

  await expect(
    aprobarAutorizacion(formulario({ authorization_id: AUTHORIZATION_ID })),
  ).rejects.toThrowError(`redirect:/oauth/consent?authorization_id=${AUTHORIZATION_ID}&error=aprobacion`);
  expect(mocks.revocar).not.toHaveBeenCalled();
});

it("TK-85 · RN-MCP-01: sin coincidencia entre el detalle de sesión y el actor no crea la conexión ni aprueba", async () => {
  mocks.detalleSesion.mockResolvedValue({
    usuarioId: "00000000-0000-4000-8000-000000000099",
    sessionId: SESSION_ID,
    esAal2: true,
  });

  await expect(
    aprobarAutorizacion(formulario({ authorization_id: AUTHORIZATION_ID })),
  ).rejects.toThrowError(`redirect:/oauth/consent?authorization_id=${AUTHORIZATION_ID}&error=sesion-web`);
  expect(mocks.autorizarOAuth).not.toHaveBeenCalled();
  expect(mocks.getAuthorizationDetails).not.toHaveBeenCalled();
  expect(mocks.approveAuthorization).not.toHaveBeenCalled();
});

it("TK-85: rechazar deniega en Supabase sin crear conexión propia", async () => {
  await expect(
    rechazarAutorizacion(formulario({ authorization_id: AUTHORIZATION_ID, redirect_uri: "https://evil.example.com" })),
  ).rejects.toThrowError(
    "redirect:http://127.0.0.1:33445/callback?error=access_denied&state=estado-uno",
  );

  expect(mocks.autorizarOAuth).not.toHaveBeenCalled();
  expect(mocks.denyAuthorization).toHaveBeenCalledWith(AUTHORIZATION_ID, { skipBrowserRedirect: true });
});

it("TK-85: sin configuración MCP del contenedor no se expone el flujo ni se toca Supabase o la base", async () => {
  mocks.configuracion.mockReturnValue(null);

  await expect(
    aprobarAutorizacion(formulario({ authorization_id: AUTHORIZATION_ID })),
  ).rejects.toThrowError(`redirect:/oauth/consent?authorization_id=${AUTHORIZATION_ID}&error=deshabilitado`);
  await expect(
    rechazarAutorizacion(formulario({ authorization_id: AUTHORIZATION_ID })),
  ).rejects.toThrowError(`redirect:/oauth/consent?authorization_id=${AUTHORIZATION_ID}&error=deshabilitado`);

  expect(mocks.consentimientoOAuth).not.toHaveBeenCalled();
  expect(mocks.detalleSesion).not.toHaveBeenCalled();
  expect(mocks.autorizarOAuth).not.toHaveBeenCalled();
  expect(mocks.approveAuthorization).not.toHaveBeenCalled();
  expect(mocks.denyAuthorization).not.toHaveBeenCalled();
});

it("TK-85 · RN-AUT-03: sin feriados:administrar no lee el detalle de sesión, no crea conexión ni decide", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD" }));

  await expect(
    aprobarAutorizacion(formulario({ authorization_id: AUTHORIZATION_ID })),
  ).rejects.toThrowError(`redirect:/oauth/consent?authorization_id=${AUTHORIZATION_ID}&error=sin-permiso`);

  expect(mocks.detalleSesion).not.toHaveBeenCalled();
  expect(mocks.getAuthorizationDetails).not.toHaveBeenCalled();
  expect(mocks.autorizarOAuth).not.toHaveBeenCalled();
});

it("TK-85: sin sesión manda al login con vuelta al consentimiento, y con sesión pendiente a verificar el doble factor", async () => {
  mocks.actual.mockResolvedValue(null);
  await expect(
    aprobarAutorizacion(formulario({ authorization_id: AUTHORIZATION_ID })),
  ).rejects.toThrowError(
    `redirect:/login?next=%2Foauth%2Fconsent%3Fauthorization_id%3D${AUTHORIZATION_ID}`,
  );

  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH", sesionVerificada: false }));
  await expect(
    aprobarAutorizacion(formulario({ authorization_id: AUTHORIZATION_ID })),
  ).rejects.toThrowError(
    `redirect:/login/verificar?next=%2Foauth%2Fconsent%3Fauthorization_id%3D${AUTHORIZATION_ID}`,
  );

  expect(mocks.autorizarOAuth).not.toHaveBeenCalled();
  expect(mocks.approveAuthorization).not.toHaveBeenCalled();
});

it("TK-85: un authorization_id con path traversal se rechaza sin llamar a Supabase", async () => {
  await expect(
    aprobarAutorizacion(formulario({ authorization_id: "../../admin/oauth/clients" })),
  ).rejects.toThrowError("redirect:/oauth/consent?error=invalida");

  expect(mocks.getAuthorizationDetails).not.toHaveBeenCalled();
  expect(mocks.autorizarOAuth).not.toHaveBeenCalled();
});
