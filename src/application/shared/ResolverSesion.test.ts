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
    expect(cargar).toHaveBeenCalledWith(usuario.id, null);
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
