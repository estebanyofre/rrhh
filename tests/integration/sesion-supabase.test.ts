import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearResolverSesion } from "@/application/shared/ResolverSesion";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { crearClienteSesion } from "@/infrastructure/supabase/clienteSesion";
import { VerificadorSesionSupabase } from "@/infrastructure/supabase/VerificadorSesionSupabase";
import { crearCambiarEstadoUsuario } from "@/application/identidad/CambiarEstadoUsuario";
import { DrizzleEstadoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleEstadoUsuario";
import { uuidDe } from "@/domain/shared/Ids";

const url = process.env.SUPABASE_TEST_URL;
const key = process.env.SUPABASE_TEST_KEY;
const adminKey = process.env.SUPABASE_TEST_ADMIN_KEY;
const ownerUrl = process.env.DATABASE_URL_TEST;
const appUrl = process.env.DATABASE_URL_TEST_RRHH;
if (!url || !key || !adminKey) throw new Error("Falta configuración local de Auth para las pruebas");
if (!ownerUrl || !appUrl) throw new Error("Faltan las conexiones de prueba a PostgreSQL");
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) {
  throw new Error("La prueba de Auth requiere Supabase local");
}

const admin = createClient(url, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
const owner = postgres(ownerUrl, { max: 1, prepare: false });
const app = postgres(appUrl, { max: 1, prepare: false });
const lector = new DrizzleLectorContextoUsuario(drizzle(app));
const email = `${randomUUID()}@example.invalid`;
const password = `${randomUUID()}Aa1!`;
let id = "";
let perfilCreado: string | undefined;

beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw error ?? new Error("No se creó el usuario de prueba");
  id = data.user.id;

  const creados = await owner`INSERT INTO public.perfiles (codigo, nombre)
    VALUES ('ADMIN', 'Administrador') ON CONFLICT (codigo) DO NOTHING RETURNING id`;
  const [perfil] = creados.length
    ? creados
    : await owner`SELECT id FROM public.perfiles WHERE codigo = 'ADMIN'`;
  if (!perfil) throw new Error("No se pudo preparar el perfil del usuario de prueba");
  if (creados.length) perfilCreado = perfil.id as string;
  await owner`INSERT INTO public.usuarios (id, email, nombres, apellido)
    VALUES (${id}, ${email}, 'Sesión', 'De prueba')`;
  // TK-39: el perfil ADMIN vive en la membresia de la empresa demo.
  await owner`INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
    SELECT e.id, ${id}, ${perfil.id}, true, 'ACTIVA' FROM public.empresas e
    WHERE e.nombre = 'RRHH Demo S.A.'`;
});
afterAll(async () => {
  try {
    if (id) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
    }
    if (perfilCreado) await owner`DELETE FROM public.perfiles WHERE id = ${perfilCreado}`;
  } finally {
    await Promise.all([app.end(), owner.end()]);
  }
});

describe("sesión SSR contra Auth local", () => {
  it("UC-04 · RN-AUT-02: solo ADMIN cambia el estado y la sesión abierta pierde acceso sin borrar al usuario", async () => {
    const administrador = await lector.cargar(uuidDe<"Usuario">("00000000-0000-4000-8000-000000000101"), null);
    const rrhh = await lector.cargar(uuidDe<"Usuario">("00000000-0000-4000-8000-000000000102"), null);
    if (!administrador || !rrhh) throw new Error("Faltan los operadores de prueba");
    const destino = uuidDe<"Usuario">(id);
    const registro = new DrizzleEstadoUsuario(drizzle(app));
    const cambiar = crearCambiarEstadoUsuario(registro);
    const almacen = new Map<string, string>();
    const cliente = crearClienteSesion(url, key, {
      getAll: () => [...almacen].map(([name, value]) => ({ name, value })),
      setAll: (valores) => valores.forEach(({ name, value }) => almacen.set(name, value)),
    });
    expect((await cliente.auth.signInWithPassword({ email, password })).error).toBeNull();
    const verificador = new VerificadorSesionSupabase(cliente.auth);
    const resolver = crearResolverSesion(verificador, lector);
    expect(await resolver()).toMatchObject({ id });
    await expect(cambiar(rrhh.contexto, destino, false)).rejects.toMatchObject({ codigo: "AUT-PERMISO-INSUFICIENTE" });
    await expect(registro.guardar(rrhh.contexto, destino, false)).rejects.toMatchObject({ codigo: "AUT-PERMISO-INSUFICIENTE" });
    await cambiar(administrador.contexto, destino, false);
    expect(await verificador.verificar()).toBe(id);
    expect(await resolver()).toMatchObject({ id, empresaId: null, perfil: null });
    expect(await lector.cargar(destino, null)).toMatchObject({ contexto: { id, email, empresaId: null } });
    await cambiar(administrador.contexto, destino, true);
    expect(await resolver()).toMatchObject({ id });
  });

  it("verifica la sesión desde cookies de una petición y aísla otra sin cookies", async () => {
    const almacen = new Map<string, string>();
    const cookies = {
      getAll: () => Array.from(almacen, ([name, value]) => ({ name, value })),
      setAll: (valores: { name: string; value: string }[]) => {
        for (const { name, value } of valores) almacen.set(name, value);
      },
    };
    const login = crearClienteSesion(url, key, cookies);
    const { error } = await login.auth.signInWithPassword({ email, password });
    expect(error).toBeNull();
    expect(almacen.size).toBeGreaterThan(0);

    const peticion = crearClienteSesion(url, key, cookies);
    await expect(new VerificadorSesionSupabase(peticion.auth).verificar()).resolves.toBe(id);

    const contexto = await crearResolverSesion(
      new VerificadorSesionSupabase(peticion.auth),
      lector,
    )();
    expect(contexto).toMatchObject({
      id,
      email,
      nombre: "Sesión De prueba",
      perfil: "ADMIN",
    });

    const otra = crearClienteSesion(url, key, { getAll: () => [], setAll: () => {} });
    await expect(crearResolverSesion(new VerificadorSesionSupabase(otra.auth), lector)()).resolves.toBeNull();

    const alterada = crearClienteSesion(url, key, {
      getAll: () => Array.from(almacen, ([name]) => ({ name, value: "sesion-alterada" })),
      setAll: () => {},
    });
    await expect(crearResolverSesion(new VerificadorSesionSupabase(alterada.auth), lector)()).resolves.toBeNull();
  });
});
