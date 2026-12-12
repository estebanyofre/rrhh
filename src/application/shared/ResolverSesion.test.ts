import { describe, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { crearResolverSesion } from "./ResolverSesion";

describe("resolución de sesión", () => {
  it("rechaza una sesión no verificada sin consultar datos de usuario", async () => {
    const cargar = vi.fn();
    const resolver = crearResolverSesion({ verificar: async () => null }, { cargar });
    await expect(resolver()).resolves.toBeNull();
    expect(cargar).not.toHaveBeenCalled();
  });

  it("RN-AUT-02: rechaza un usuario inactivo aunque la sesión sea válida", async () => {
    const usuario = unUsuario();
    const resolver = crearResolverSesion(
      { verificar: async () => usuario.id },
      { cargar: async () => ({ contexto: usuario, activo: false, perfilActivo: true }) },
    );
    await expect(resolver()).resolves.toBeNull();
  });

  it("acepta solo el contexto activo correspondiente a la identidad verificada", async () => {
    const usuario = unUsuario();
    const cargar = vi.fn(async () => ({ contexto: usuario, activo: true, perfilActivo: true }));
    const resolver = crearResolverSesion({ verificar: async () => usuario.id }, { cargar });
    await expect(resolver()).resolves.toBe(usuario);
    expect(cargar).toHaveBeenCalledWith(usuario.id, null, null);
  });

  it("rechaza un perfil inactivo o un contexto de otro usuario", async () => {
    const usuario = unUsuario();
    const otro = unUsuario({ id: "00000000-0000-4000-8000-000000000002" });
    const identidad = { verificar: async () => usuario.id };
    await expect(crearResolverSesion(identidad, {
      cargar: async () => ({ contexto: usuario, activo: true, perfilActivo: false }),
    })()).resolves.toBeNull();
    await expect(crearResolverSesion(identidad, {
      cargar: async () => ({ contexto: otro, activo: true, perfilActivo: true }),
    })()).resolves.toBeNull();
  });
});

describe("RN-AUT-17 y RN-AUT-22 (TK-56): doble factor en la resolución de sesión", () => {
  const sessionId = "22222222-2222-4222-8222-222222222222";

  function resolverCon(usuario: ReturnType<typeof unUsuario>, extra: {
    tieneDobleFactor?: boolean;
    sesionRegistrada?: boolean;
    esAal2?: boolean;
  }) {
    return crearResolverSesion(
      { verificar: async () => usuario.id },
      {
        cargar: async () => ({
          contexto: usuario,
          activo: true,
          perfilActivo: true,
          tieneDobleFactor: extra.tieneDobleFactor ?? usuario.tieneDobleFactor,
          sesionRegistrada: extra.sesionRegistrada ?? false,
        }),
      },
      async () => null,
      async () => ({ sessionId, esAal2: extra.esAal2 ?? false }),
    );
  }

  it("RN-AUT-17: sin doble factor la sesión está verificada", async () => {
    const usuario = unUsuario();
    await expect(resolverCon(usuario, {})()).resolves.toMatchObject({ tieneDobleFactor: false, sesionVerificada: true });
  });

  it("RN-AUT-22: con factor y sin verificar, el contexto queda pendiente pero existe", async () => {
    const usuario = unUsuario({ tieneDobleFactor: true, sesionVerificada: false });
    await expect(resolverCon(usuario, {})()).resolves.toMatchObject({
      tieneDobleFactor: true,
      sesionVerificada: false,
    });
  });

  it("RN-AUT-22: el nivel aal2 verifica la sesión", async () => {
    const usuario = unUsuario({ tieneDobleFactor: true, sesionVerificada: false });
    await expect(resolverCon(usuario, { esAal2: true })()).resolves.toMatchObject({ sesionVerificada: true });
  });

  it("RN-AUT-22: una sesión registrada por dispositivo o respaldo verifica", async () => {
    const usuario = unUsuario({ tieneDobleFactor: true, sesionVerificada: false });
    await expect(resolverCon(usuario, { sesionRegistrada: true })()).resolves.toMatchObject({ sesionVerificada: true });
  });
});
