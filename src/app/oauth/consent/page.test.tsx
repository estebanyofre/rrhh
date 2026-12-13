import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import ConsentimientoOAuthPage from "./page";

/**
 * TK-85 · pantalla de consentimiento OAuth del piloto MCP: muestra solo lo
 * que Supabase Auth declara para la autorización, detrás de la configuración
 * del contenedor, con sesión verificada, empresa exacta y el permiso piloto.
 */

const AUTHORIZATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const rrhh = unUsuario({ perfil: "RRHH" });

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  consentimientoOAuth: vi.fn(),
  getAuthorizationDetails: vi.fn(),
  configuracion: vi.fn(),
}));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({
    sesion: { actual: mocks.actual },
    conexionesMcp: {
      configuracion: mocks.configuracion,
      consentimientoOAuth: mocks.consentimientoOAuth,
    },
  }),
}));
vi.mock("./acciones", () => ({
  aprobarAutorizacion: vi.fn(),
  rechazarAutorizacion: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

function pagina(parametros: Record<string, string> = {}) {
  return ConsentimientoOAuthPage({
    searchParams: Promise.resolve({ authorization_id: AUTHORIZATION_ID, ...parametros }),
  });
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
  });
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
      scope: "openid profile",
    },
    error: null,
  });
});

it("TK-85: muestra los detalles oficiales y las dos decisiones, sin otros permisos del perfil", async () => {
  render(await pagina());

  expect(screen.getByRole("heading", { name: "Autorizar Mi asistente MCP" })).toBeInTheDocument();
  expect(mocks.getAuthorizationDetails).toHaveBeenCalledWith(AUTHORIZATION_ID);
  expect(screen.getByText(rrhh.email)).toBeInTheDocument();
  expect(screen.getByText("feriados:administrar")).toBeInTheDocument();
  expect(screen.getByText("openid")).toBeInTheDocument();
  expect(screen.getByText("profile")).toBeInTheDocument();
  expect(screen.getByText("http://127.0.0.1:33445/callback")).toBeInTheDocument();
  expect(screen.getByText(/No podrá escribir por MCP ni ver sueldos o legajos/)).toBeInTheDocument();
  expect(screen.queryByText(/personal:leer/)).not.toBeInTheDocument();

  const formularios = document.querySelectorAll("form");
  expect(formularios).toHaveLength(2);
  for (const form of formularios) {
    expect(form.querySelector('input[name="authorization_id"]')).toHaveValue(AUTHORIZATION_ID);
    // Ni client_id ni redirect_uri viajan en el formulario: se recargan de Supabase.
    expect(form.querySelector('input[name="client_id"]')).toBeNull();
    expect(form.querySelector('input[name="redirect_uri"]')).toBeNull();
  }
  expect(screen.getByRole("button", { name: "Autorizar acceso" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Rechazar" })).toBeInTheDocument();
});

it("TK-85: tras un approve fallido muestra el error reintentable sin revocar y permite reintentar", async () => {
  render(await pagina({ error: "aprobacion" }));

  expect(screen.getByText(/No revocamos ninguna conexión previa válida/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Autorizar acceso" })).toBeInTheDocument();
});

it("TK-85: sin configuración MCP del contenedor no se cargan detalles ni se ofrece el flujo", async () => {
  mocks.configuracion.mockReturnValue(null);
  render(await pagina());

  expect(screen.getByRole("heading", { name: "Autorización no disponible" })).toBeInTheDocument();
  expect(screen.getByText(/no están habilitadas/i)).toBeInTheDocument();
  expect(mocks.consentimientoOAuth).not.toHaveBeenCalled();
  expect(mocks.getAuthorizationDetails).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: /Autorizar|Rechazar/ })).not.toBeInTheDocument();
});

it("TK-85 · RN-AUT-03: sin feriados:administrar muestra Sin permiso y no consulta los detalles", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD" }));
  render(await pagina());

  expect(screen.getByRole("heading", { name: "Sin permiso" })).toBeInTheDocument();
  expect(mocks.getAuthorizationDetails).not.toHaveBeenCalled();
});

it("TK-85 · RN-MCP-01: sin empresa activa exacta no consulta los detalles y manda a elegir empresa", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH", empresaId: null }));
  render(await pagina());

  expect(screen.getByRole("heading", { name: "Elegí una empresa primero" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Elegir empresa" })).toHaveAttribute("href", "/empresas");
  expect(mocks.getAuthorizationDetails).not.toHaveBeenCalled();
});

it("TK-85 · RN-AUT-22: con la sesión pendiente redirige a verificar el doble factor conservando el consentimiento", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH", sesionVerificada: false }));

  await expect(pagina()).rejects.toThrowError(
    `redirect:/login/verificar?next=%2Foauth%2Fconsent%3Fauthorization_id%3D${AUTHORIZATION_ID}`,
  );
  expect(mocks.getAuthorizationDetails).not.toHaveBeenCalled();
});

it("TK-85: si los detalles oficiales son de otro usuario, no se muestra el consentimiento", async () => {
  mocks.getAuthorizationDetails.mockResolvedValue({
    data: {
      authorization_id: AUTHORIZATION_ID,
      redirect_uri: "http://127.0.0.1:33445/callback",
      client: { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Mi asistente MCP", uri: "", logo_uri: "" },
      user: { id: "00000000-0000-4000-8000-000000000099", email: "otro@prueba.local" },
      scope: "openid",
    },
    error: null,
  });
  render(await pagina());

  expect(screen.getByRole("heading", { name: "Autorización no disponible" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Autorizar|Rechazar/ })).not.toBeInTheDocument();
});

it("TK-85: si Supabase ya tenía el consentimiento, sigue su redirect oficial validado", async () => {
  mocks.getAuthorizationDetails.mockResolvedValue({
    data: { redirect_url: "http://127.0.0.1:33445/callback?code=previo&state=s" },
    error: null,
  });

  await expect(pagina()).rejects.toThrowError(
    "redirect:http://127.0.0.1:33445/callback?code=previo&state=s",
  );
});
