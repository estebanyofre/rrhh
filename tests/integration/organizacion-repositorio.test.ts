import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { crearListarUnidades } from "@/application/organizacion/ListarUnidades";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/DrizzleUnitOfWork";
import { crearRepositoriosDrizzle } from "@/infrastructure/persistence/drizzle/repositorios";
import { unUsuario } from "@/testing/usuario";

const ownerUrl = process.env.DATABASE_URL_TEST;
const appUrl = process.env.DATABASE_URL_TEST_RRHH;
if (!ownerUrl || !appUrl) {
  throw new Error("DATABASE_URL_TEST y DATABASE_URL_TEST_RRHH son obligatorias");
}
for (const url of [ownerUrl, appUrl]) {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) {
    throw new Error("La prueba del repositorio requiere una base local");
  }
}
if (new URL(appUrl).username !== "rrhh_app") {
  throw new Error("DATABASE_URL_TEST_RRHH debe conectarse como rrhh_app");
}

const owner = postgres(ownerUrl, { max: 1, prepare: false });
const app = postgres(appUrl, { max: 1, prepare: false });
const uow = new DrizzleUnitOfWork(drizzle(app), crearRepositoriosDrizzle);
const activo = randomUUID();
const inactivo = randomUUID();
const empresaNombre = `Repositorio ${randomUUID()}`;
let empresaId: string | undefined;

beforeAll(async () => {
  const [perfil] = await owner`SELECT id FROM public.perfiles WHERE codigo = 'ADMIN'`;
  if (!perfil) throw new Error("Falta el perfil ADMIN del seed");
  for (const [id, activoUsuario] of [[activo, true], [inactivo, false]] as const) {
    await owner`INSERT INTO auth.users (id, email) VALUES (${id}, ${`${id}@example.invalid`})`;
    await owner`INSERT INTO public.usuarios (id, email, perfil_id, activo)
      VALUES (${id}, ${`${id}@example.invalid`}, ${perfil.id}, ${activoUsuario})`;
  }
  const [empresa] = await owner`INSERT INTO public.empresas (nombre)
    VALUES (${empresaNombre}) RETURNING id`;
  empresaId = empresa?.id;
  if (!empresaId) throw new Error("No se creó la empresa de prueba");
  await owner`INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre, activa) VALUES
    (${empresaId}, ${`B-${empresaNombre}`}, 'Comercial', true),
    (${empresaId}, ${`A-${empresaNombre}`}, 'Administración', true),
    (${empresaId}, ${`C-${empresaNombre}`}, 'Depósito', false)`;
});

afterAll(async () => {
  try {
    await owner`DELETE FROM auth.users WHERE id = ANY(${[activo, inactivo]}::uuid[])`;
    if (empresaId) {
      await owner`DELETE FROM public.unidades_negocio WHERE empresa_id = ${empresaId}`;
      await owner`DELETE FROM public.empresas WHERE id = ${empresaId}`;
    }
  } finally {
    await Promise.all([app.end(), owner.end()]);
  }
});

describe("repositorio Drizzle de organización", () => {
  it("lista todas las unidades, activas e inactivas, en orden de código", async () => {
    const listar = crearListarUnidades(uow);
    const unidades = await listar(unUsuario({ id: activo, perfil: "ADMIN" }));
    expect(unidades).toEqual([
      { id: expect.any(Number), codigo: `A-${empresaNombre}`, nombre: "Administración", activa: true },
      { id: expect.any(Number), codigo: `B-${empresaNombre}`, nombre: "Comercial", activa: true },
      { id: expect.any(Number), codigo: `C-${empresaNombre}`, nombre: "Depósito", activa: false },
    ]);
  });

  it("RLS: un usuario desactivado no ve ninguna unidad aunque el caso de uso lo intente", async () => {
    const listar = crearListarUnidades(uow);
    await expect(listar(unUsuario({ id: inactivo, perfil: "ADMIN" }))).resolves.toEqual([]);
  });

  it("el rol de la aplicación no es dueño, superusuario ni omite RLS", async () => {
    const [rol] = await app`SELECT current_user AS nombre, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
      FROM pg_roles WHERE rolname = current_user`;
    expect(rol).toMatchObject({
      nombre: "rrhh_app",
      rolsuper: false,
      rolbypassrls: false,
      rolcreatedb: false,
      rolcreaterole: false,
    });
    const [tabla] = await app`SELECT tableowner FROM pg_tables
      WHERE schemaname = 'public' AND tablename = 'unidades_negocio'`;
    expect(tabla?.tableowner).not.toBe("rrhh_app");
  });
});
