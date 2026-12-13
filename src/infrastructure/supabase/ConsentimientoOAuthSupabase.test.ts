import { beforeEach, expect, it, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";
import { ConsentimientoOAuthSupabase } from "./ConsentimientoOAuthSupabase";

/**
 * TK-85 · el adaptador delega en `auth.oauth` tal cual y convierte un
 * rechazo inesperado en `{ data: null, error }`, sin registrar nada.
 */

const oauth = {
  getAuthorizationDetails: vi.fn(),
  approveAuthorization: vi.fn(),
  denyAuthorization: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
});

it("TK-85: delega get/approve/deny conservando las opciones del llamador", async () => {
  oauth.getAuthorizationDetails.mockResolvedValue({ data: { redirect_url: "https://app.example.com/cb?code=x" }, error: null });
  oauth.approveAuthorization.mockResolvedValue({ data: { redirect_url: "https://app.example.com/cb?code=y" }, error: null });
  oauth.denyAuthorization.mockResolvedValue({ data: { redirect_url: "https://app.example.com/cb?error=access_denied" }, error: null });

  const adaptador = new ConsentimientoOAuthSupabase(oauth);
  await expect(adaptador.getAuthorizationDetails("aut-1")).resolves.toEqual({
    data: { redirect_url: "https://app.example.com/cb?code=x" },
    error: null,
  });
  await expect(
    adaptador.approveAuthorization("aut-1", { skipBrowserRedirect: true }),
  ).resolves.toEqual({ data: { redirect_url: "https://app.example.com/cb?code=y" }, error: null });
  await expect(
    adaptador.denyAuthorization("aut-1", { skipBrowserRedirect: true }),
  ).resolves.toEqual({ data: { redirect_url: "https://app.example.com/cb?error=access_denied" }, error: null });

  expect(oauth.getAuthorizationDetails).toHaveBeenCalledWith("aut-1");
  expect(oauth.approveAuthorization).toHaveBeenCalledWith("aut-1", { skipBrowserRedirect: true });
  expect(oauth.denyAuthorization).toHaveBeenCalledWith("aut-1", { skipBrowserRedirect: true });
});

it("TK-85: acepta el `auth.oauth` real del cliente SSR de sesión (compatibilidad del cableado)", () => {
  const supabase = createServerClient("https://proyecto.supabase.co", "sb_publishable_prueba", {
    cookies: { getAll: () => [], setAll: () => undefined },
  });

  expect(new ConsentimientoOAuthSupabase(supabase.auth.oauth)).toBeInstanceOf(ConsentimientoOAuthSupabase);
});

it("TK-85: ante un rechazo devuelve data nula y el error, sin lanzar", async () => {
  oauth.getAuthorizationDetails.mockRejectedValue(new Error("red caída"));
  oauth.approveAuthorization.mockRejectedValue(new Error("red caída"));

  const adaptador = new ConsentimientoOAuthSupabase(oauth);
  const detalles = await adaptador.getAuthorizationDetails("aut-1");
  expect(detalles.data).toBeNull();
  expect(detalles.error).toBeInstanceOf(Error);

  const aprobado = await adaptador.approveAuthorization("aut-1", { skipBrowserRedirect: true });
  expect(aprobado.data).toBeNull();
  expect(aprobado.error).toBeInstanceOf(Error);
});
