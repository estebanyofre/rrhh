import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { crearListarUnidades } from "@/application/organizacion/ListarUnidades";
import { crearRegistrarUnidad } from "@/application/organizacion/RegistrarUnidad";
import { crearRenombrarUnidad } from "@/application/organizacion/RenombrarUnidad";
import { crearDesactivarUnidad } from "@/application/organizacion/DesactivarUnidad";
import { empresaId as idDeEmpresa } from "@/domain/shared/Ids";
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
const app = postgres(appUrl, { max: 2, prepare: false });
const uow = new DrizzleUnitOfWork(drizzle(app), crearRepositoriosDrizzle);
const activo = randomUUID();
const inactivo = randomUUID();
const sufijoFixture = randomUUID();
let empresaId: string | undefined;

beforeAll(async () => {
  const [empresa] = await owner<{ id: string }[]>`
    SELECT id FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'`;
  if (!empresa) throw new Error("Falta la empresa del seed");
  empresaId = empresa.id;
  const [perfil] = await owner`SELECT id FROM public.perfiles WHERE codigo = 'ADMIN'`;
  if (!perfil) throw new Error("Falta el perfil ADMIN del seed");
  for (const [id, activoUsuario] of [[activo, true], [inactivo, false]] as const) {
    await owner`INSERT INTO auth.users (id, email) VALUES (${id}, ${`${id}@example.invalid`})`;
    await owner`INSERT INTO public.usuarios (id, email, activo)
      VALUES (${id}, ${`${id}@example.invalid`}, ${activoUsuario})`;
    await owner`INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
      VALUES (${empresaId}, ${id}, ${perfil.id}, true, 'ACTIVA')`;
  }
  await owner`INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre, activa) VALUES
    (${empresaId}, ${`B-${sufijoFixture}`}, 'Comercial', true),
    (${empresaId}, ${`A-${sufijoFixture}`}, 'Administración', true),
    (${empresaId}, ${`C-${sufijoFixture}`}, 'Depósito', false)`;
});

afterAll(async () => {
  try {
    await owner`DELETE FROM auth.users WHERE id = ANY(${[activo, inactivo]}::uuid[])`;
    if (empresaId) {
      await owner`DELETE FROM public.unidades_negocio
        WHERE empresa_id = ${empresaId} AND codigo LIKE ${`%${sufijoFixture}`}`;
    }
  } finally {
    await Promise.all([app.end(), owner.end()]);
  }
});

describe("repositorio Drizzle de organización", () => {
  it("UC-05 · RN-ORG-02: desactiva la unidad y conserva su registro", async () => {
    const usuario = unUsuario({ id: activo, perfil: "ADMIN" });
    const codigo = `Desactivación ${sufijoFixture}`;
    const id = await crearRegistrarUnidad(uow)(usuario, {
      empresaId: idDeEmpresa(Number(empresaId)), codigo, nombre: "Unidad por desactivar",
    });
    const desactivar = crearDesactivarUnidad(uow);
    await desactivar(usuario, id);
    await desactivar(usuario, id);
    await expect(app.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${activo}, true)`;
      await tx`delete from public.unidades_negocio where id = ${id}`;
    })).rejects.toMatchObject({ code: "42501" });
    expect(await crearListarUnidades(uow)(usuario)).toContainEqual({
      id, codigo, nombre: "Unidad por desactivar", activa: false,
    });
  });

  it("UC-05 · RN-ORG-01: cambia el nombre de una unidad y protege su código en PostgreSQL", async () => {
    const usuario = unUsuario({ id: activo, perfil: "ADMIN" });
    const codigo = `Edición ${sufijoFixture}`;
    const id = await crearRegistrarUnidad(uow)(usuario, {
      empresaId: idDeEmpresa(Number(empresaId)), codigo, nombre: "Nombre anterior",
    });
    await expect(crearRenombrarUnidad(uow)(usuario, id, "Nombre nuevo")).resolves.toBeUndefined();
    await expect(app.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${activo}, true)`;
      await tx`update public.unidades_negocio set codigo = 'MODIFICADO' where id = ${id}`;
    })).rejects.toMatchObject({ code: "42501" });
    expect(await crearListarUnidades(uow)(usuario)).toContainEqual({
      id, codigo, nombre: "Nombre nuevo", activa: true,
    });
  });

  it("UC-05 · RN-ORG-01: rechaza códigos duplicados dentro de la empresa, incluso en altas concurrentes", async () => {
    const registrar = crearRegistrarUnidad(uow);
    const usuario = unUsuario({ id: activo, perfil: "ADMIN" });
    const empresa = idDeEmpresa(Number(empresaId));
    await expect(registrar(usuario, { empresaId: empresa, codigo: `A-${sufijoFixture}`, nombre: "Otra" }))
      .rejects.toMatchObject({ codigo: "ORG-CODIGO-DUPLICADO" });
    const codigo = `Nueva ${sufijoFixture}`;
    const resultados = await Promise.allSettled([
      registrar(usuario, { empresaId: empresa, codigo, nombre: "Nueva" }),
      registrar(usuario, { empresaId: empresa, codigo, nombre: "Otra nueva" }),
    ]);
    expect(resultados).toContainEqual({ status: "fulfilled", value: expect.any(Number) });
    expect(resultados).toContainEqual({ status: "rejected", reason: expect.objectContaining({ codigo: "ORG-CODIGO-DUPLICADO" }) });
  });

  it("UC-05 · RN-AUT-02: RLS impide el alta desde un contexto inactivo", async () => {
    const usuario = unUsuario({ id: inactivo, perfil: "ADMIN" });
    await expect(crearRegistrarUnidad(uow)(usuario, {
      empresaId: idDeEmpresa(Number(empresaId)),
      codigo: `Bloqueada ${sufijoFixture}`,
      nombre: "Bloqueada",
    })).rejects.toMatchObject({ cause: { code: "42501" } });
  });

  it("lista todas las unidades, activas e inactivas, en orden de código", async () => {
    const listar = crearListarUnidades(uow);
    const unidades = await listar(unUsuario({ id: activo, perfil: "ADMIN" }));
    expect(unidades.filter((unidad) => unidad.codigo.endsWith(`-${sufijoFixture}`))).toEqual([
      { id: expect.any(Number), codigo: `A-${sufijoFixture}`, nombre: "Administración", activa: true },
      { id: expect.any(Number), codigo: `B-${sufijoFixture}`, nombre: "Comercial", activa: true },
      { id: expect.any(Number), codigo: `C-${sufijoFixture}`, nombre: "Depósito", activa: false },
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
