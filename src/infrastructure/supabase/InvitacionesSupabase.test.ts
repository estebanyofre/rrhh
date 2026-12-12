import { expect, it, vi } from "vitest";
import { InvitacionesSupabase } from "./InvitacionesSupabase";

const id = "d3109db6-04f0-481f-be69-4d519699b335";

it("T7.2: crea el usuario confirmado y devuelve el enlace de invitación sin enviar correo", async () => {
  const createUser = vi.fn(async () => ({ data: { user: { id } }, error: null }));
  const generateLink = vi.fn(async () => ({
    data: { properties: { hashed_token: "tok123" } }, error: null,
  }));
  const proveedor = new InvitacionesSupabase(
    { createUser, generateLink, deleteUser: vi.fn() } as never,
    "https://app.example/auth/aceptar",
  );
  await expect(proveedor.invitar("ana@example.com")).resolves.toEqual({
    id,
    enlace: "https://app.example/auth/aceptar?token_hash=tok123&type=recovery",
  });
  expect(createUser).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    email: "ana@example.com", email_confirm: true,
    password: expect.any(String),
  }));
  expect(generateLink).toHaveBeenCalledExactlyOnceWith({
    type: "recovery", email: "ana@example.com",
    options: { redirectTo: "https://app.example/auth/aceptar" },
  });
});

it("T7.2: con correo usa inviteUserByEmail y no devuelve enlace", async () => {
  const inviteUserByEmail = vi.fn(async () => ({ data: { user: { id } }, error: null }));
  const proveedor = new InvitacionesSupabase(
    { createUser: vi.fn(), generateLink: vi.fn(), inviteUserByEmail, deleteUser: vi.fn() } as never,
    "https://app.example/auth/aceptar",
  );
  await expect(proveedor.invitar("ana@example.com", true)).resolves.toEqual({ id, enlace: undefined });
  expect(inviteUserByEmail).toHaveBeenCalledExactlyOnceWith("ana@example.com", {
    redirectTo: "https://app.example/auth/aceptar",
  });
});

it("T7.2: el límite de correo del plan gratuito se mapea a USR-CORREO-LIMITADO", async () => {
  const inviteUserByEmail = vi.fn(async () => ({
    data: { user: null }, error: { code: "over_email_send_rate_limit", status: 429 },
  }));
  const proveedor = new InvitacionesSupabase(
    { createUser: vi.fn(), generateLink: vi.fn(), inviteUserByEmail, deleteUser: vi.fn() } as never,
    "https://app.example/auth/aceptar",
  );
  await expect(proveedor.invitar("ana@example.com", true)).rejects.toMatchObject({ codigo: "USR-CORREO-LIMITADO" });
});

it("T7.2: un dominio inválido al invitar por correo se mapea a USR-EMAIL-INVALIDO", async () => {
  const inviteUserByEmail = vi.fn(async () => ({
    data: { user: null }, error: { code: "email_address_invalid", status: 400 },
  }));
  const proveedor = new InvitacionesSupabase(
    { createUser: vi.fn(), generateLink: vi.fn(), inviteUserByEmail, deleteUser: vi.fn() } as never,
    "https://app.example/auth/aceptar",
  );
  await expect(proveedor.invitar("ana@gamil.com", true)).rejects.toMatchObject({ codigo: "USR-EMAIL-INVALIDO" });
});

it("UC-60 · RN-AUT-15: genera el enlace de recuperación para un usuario existente sin crearlo", async () => {
  const createUser = vi.fn();
  const generateLink = vi.fn(async () => ({
    data: { properties: { hashed_token: "tok123" } }, error: null,
  }));
  const proveedor = new InvitacionesSupabase(
    { createUser, generateLink, deleteUser: vi.fn() } as never,
    "https://app.example/auth/aceptar",
  );
  await expect(proveedor.enlaceRecuperacion("ana@example.com")).resolves.toBe(
    "https://app.example/auth/aceptar?token_hash=tok123&type=recovery",
  );
  expect(createUser).not.toHaveBeenCalled();
  expect(generateLink).toHaveBeenCalledExactlyOnceWith({
    type: "recovery", email: "ana@example.com",
    options: { redirectTo: "https://app.example/auth/aceptar" },
  });
});

it("UC-60: si Supabase no puede generar el enlace, no devuelve ninguno", async () => {
  const generateLink = vi.fn(async () => ({ data: null, error: { code: "user_not_found" } }));
  const proveedor = new InvitacionesSupabase(
    { createUser: vi.fn(), generateLink, deleteUser: vi.fn() } as never,
    "https://app.example/auth/aceptar",
  );
  await expect(proveedor.enlaceRecuperacion("ana@example.com")).rejects.toThrow();
});

it("UC-02: un correo ya registrado se mapea a USR-EMAIL-DUPLICADO sin generar enlace", async () => {
  const createUser = vi.fn(async () => ({ data: { user: null }, error: { code: "email_exists" } }));
  const generateLink = vi.fn();
  const proveedor = new InvitacionesSupabase(
    { createUser, generateLink, deleteUser: vi.fn() } as never,
    "https://app.example/auth/aceptar",
  );
  await expect(proveedor.invitar("ana@example.com")).rejects.toMatchObject({ codigo: "USR-EMAIL-DUPLICADO" });
  expect(generateLink).not.toHaveBeenCalled();
});
