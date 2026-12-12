import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearGenerarRecuperacion } from "@/application/identidad/GenerarRecuperacion";
import { crearInvitarUsuario } from "@/application/identidad/InvitarUsuario";
import { uuidDe, type UsuarioId } from "@/domain/shared/Ids";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { DrizzleCorreoRecuperacion } from "@/infrastructure/persistence/drizzle/DrizzleCorreoRecuperacion";
import { DrizzleRegistroInvitacion } from "@/infrastructure/persistence/drizzle/DrizzleRegistroInvitacion";
import { InvitacionesSupabase } from "@/infrastructure/supabase/InvitacionesSupabase";

const CLAVE_VIEJA = "Vieja.2026!";
const CLAVE_NUEVA = "Nueva.2026!";

async function tokenDeMail(urlSitio: string, correo: string): Promise<string> {
  const mailpit = new URL(urlSitio);
  mailpit.port = "54324";
  const limite = Date.now() + 10_000;
  while (Date.now() < limite) {
    const lista = await fetch(`${mailpit.origin}/api/v1/messages`).then((r) => r.json()) as {
      messages: { ID: string; Subject: string }[];
    };
    const mensaje = lista.messages.find((m) => m.Subject.includes("contraseña"));
    if (mensaje) {
      const detalle = await fetch(`${mailpit.origin}/api/v1/message/${mensaje.ID}`)
        .then((r) => r.json()) as Record<string, unknown>;
      const texto = JSON.stringify(detalle);
      const token = /token_hash=([A-Za-z0-9_-]+)/.exec(texto)?.[1];
      if (token && texto.includes(correo)) return token;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("El correo de recuperación no llegó a Mailpit");
}

it("UC-59/UC-60 · RN-AUT-15/16: el enlace de administrador y el correo cambian la clave sin activar accesos", async () => {
  const {
    SUPABASE_TEST_URL: url, SUPABASE_TEST_KEY: clavePublica, SUPABASE_TEST_ADMIN_KEY: claveAdmin,
    DATABASE_URL_TEST_RRHH: conexion, DATABASE_URL_TEST: propietario,
  } = process.env;
  if (!url || !clavePublica || !claveAdmin || !conexion || !propietario || ![url, conexion, propietario].every(
    (valor) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname),
  )) {
    throw new Error("Se requiere Supabase local");
  }
  const destino = "http://localhost:3000/auth/aceptar";
  const admin = createClient(url, claveAdmin, { auth: { persistSession: false, autoRefreshToken: false } });
  const sql = postgres(conexion, { max: 1, prepare: false });
  const owner = postgres(propietario, { max: 1 });
  const db = drizzle(sql);
  const lector = new DrizzleLectorContextoUsuario(db);
  const proveedor = new InvitacionesSupabase(admin.auth.admin, destino);
  const generar = crearGenerarRecuperacion(proveedor, new DrizzleCorreoRecuperacion(db));
  const email = `${randomUUID()}@example.invalid`;
  let id: UsuarioId | undefined;
  try {
    const rrhh = await lector.cargar(uuidDe<"Usuario">("00000000-0000-4000-8000-000000000102"), null);
    if (!rrhh) throw new Error("Falta el usuario RRHH del seed");
    ({ id } = await crearInvitarUsuario(proveedor, new DrizzleRegistroInvitacion(db))(rrhh.contexto, {
      email, nombres: "Ana", apellido: "Paz", perfil: "EMPLEADO", unidades: [],
    }));
    const actual = await admin.auth.admin.updateUserById(id, { password: CLAVE_VIEJA });
    expect(actual.error).toBeNull();

    // Un empleado sin el permiso no genera enlaces (RN-AUT-03) y un id ajeno no resuelve (RN-AUT-04).
    const invitado = await lector.cargar(id, null);
    if (!invitado) throw new Error("Falta el contexto del invitado");
    await expect(generar(invitado.contexto, id)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await expect(generar(rrhh.contexto, uuidDe<"Usuario">(randomUUID()))).rejects.toMatchObject({ codigo: "USR-NO-MIEMBRO" });

    // UC-60: RRHH genera el enlace; el token cambia la clave y la nueva entra, la vieja no.
    const enlace = await generar(rrhh.contexto, id);
    const tokenAdmin = new URL(enlace).searchParams.get("token_hash");
    expect(enlace).toContain("type=recovery");
    if (!tokenAdmin) throw new Error("El enlace no trae token_hash");
    const porEnlace = createClient(url, clavePublica, { auth: { persistSession: false, autoRefreshToken: false } });
    const verificado = await porEnlace.auth.verifyOtp({ token_hash: tokenAdmin, type: "recovery" });
    expect(verificado.error).toBeNull();
    expect(verificado.data.user?.id).toBe(id);
    expect((await porEnlace.auth.updateUser({ password: CLAVE_NUEVA })).error).toBeNull();
    await porEnlace.auth.signOut();
    const inicio = createClient(url, clavePublica, { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await inicio.auth.signInWithPassword({ email, password: CLAVE_NUEVA })).error).toBeNull();
    expect((await inicio.auth.signInWithPassword({ email, password: CLAVE_VIEJA })).error).not.toBeNull();

    // UC-59: el correo llega a Mailpit con token_hash y type=recovery, y también cambia la clave.
    const porCorreo = createClient(url, clavePublica, { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await porCorreo.auth.resetPasswordForEmail(email, { redirectTo: destino })).error).toBeNull();
    const tokenCorreo = await tokenDeMail(url, email);
    const verificadoCorreo = await porCorreo.auth.verifyOtp({ token_hash: tokenCorreo, type: "recovery" });
    expect(verificadoCorreo.error).toBeNull();
    expect((await porCorreo.auth.updateUser({ password: "OtraClave.2026!" })).error).toBeNull();
    await porCorreo.auth.signOut();
    expect((await inicio.auth.signInWithPassword({ email, password: "OtraClave.2026!" })).error).toBeNull();

    // RN-AUT-15: con la cuenta inactiva el enlace se genera igual, pero el acceso sigue cortado.
    await owner`update public.usuarios set activo = false where id = ${id}`;
    expect(await generar(rrhh.contexto, id)).toContain("type=recovery");
    expect(await lector.cargar(id, null)).toMatchObject({ activo: false });
  } finally {
    try {
      if (id) {
        const { error } = await admin.auth.admin.deleteUser(id);
        if (error) throw error;
      }
    } finally {
      await Promise.all([sql.end(), owner.end()]);
    }
  }
}, 30_000);
