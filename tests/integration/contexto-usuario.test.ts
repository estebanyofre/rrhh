import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { crearResolverSesion } from "@/application/shared/ResolverSesion";
import { uuidDe } from "@/domain/shared/Ids";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";

const ownerUrl = process.env.DATABASE_URL_TEST;
const appUrl = process.env.DATABASE_URL_TEST_RRHH;
if (!ownerUrl || !appUrl) {
  throw new Error("DATABASE_URL_TEST y DATABASE_URL_TEST_RRHH son obligatorias");
}
for (const url of [ownerUrl, appUrl]) {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) {
    throw new Error("La prueba de contexto requiere una base local");
  }
}
if (new URL(appUrl).username !== "rrhh_app") {
  throw new Error("DATABASE_URL_TEST_RRHH debe conectarse como rrhh_app");
}

const owner = postgres(ownerUrl, { max: 1, prepare: false });
const app = postgres(appUrl, { max: 1, prepare: false });
const lector = new DrizzleLectorContextoUsuario(drizzle(app));

const ids = {
  activo: randomUUID(),
  inactivo: randomUUID(),
  jefe: randomUUID(),
};
const sufijoFixture = randomUUID();
const permisoInventado = `prueba:${sufijoFixture}`;
let unidades: { id: string; codigo: string }[] = [];

beforeAll(async () => {
  unidades = await owner.begin(async (tx) => {
    const [admin] = await tx`SELECT id FROM public.perfiles WHERE codigo = 'ADMIN'`;
    const [jefe] = await tx`SELECT id FROM public.perfiles WHERE codigo = 'JEFE_UNIDAD'`;
    const [empresa] = await tx`SELECT id FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'`;
    if (!admin || !jefe || !empresa) throw new Error("Faltan los perfiles o la empresa del seed");

    await tx`WITH permiso AS (
      INSERT INTO public.permisos (codigo, modulo, nombre)
      VALUES (${permisoInventado}, 'prueba', 'Permiso de prueba') RETURNING id
    )
    INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
    SELECT ${admin.id}, id FROM permiso`;

    for (const id of Object.values(ids)) {
      await tx`INSERT INTO auth.users (id, email) VALUES (${id}, ${`${id}@example.invalid`})`;
    }
    await tx`INSERT INTO public.usuarios (id, email, nombres, apellido, activo) VALUES
      (${ids.activo}, ${`${ids.activo}@example.invalid`}, 'Ana', 'Pérez', true),
      (${ids.inactivo}, ${`${ids.inactivo}@example.invalid`}, 'Beto', 'Gómez', false),
      (${ids.jefe}, ${`${ids.jefe}@example.invalid`}, 'Carla', 'Díaz', true)`;

    // TK-39: el perfil vive en la membresia de la empresa demo.
    await tx`INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado) VALUES
      (${empresa.id}, ${ids.activo}, ${admin.id}, true, 'ACTIVA'),
      (${empresa.id}, ${ids.inactivo}, ${admin.id}, true, 'ACTIVA'),
      (${empresa.id}, ${ids.jefe}, ${jefe.id}, true, 'ACTIVA')`;

    const filas = await tx<{ id: string; codigo: string }[]>`
      INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre) VALUES
        (${empresa.id}, ${`A-${sufijoFixture}`}, 'Unidad A'),
        (${empresa.id}, ${`B-${sufijoFixture}`}, 'Unidad B'),
        (${empresa.id}, ${`C-${sufijoFixture}`}, 'Unidad C') RETURNING id, codigo`;
    for (const unidad of filas.filter(({ codigo }) => !codigo.startsWith("C-"))) {
      await tx`INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
        VALUES (${empresa.id}, ${ids.jefe}, ${unidad.id})`;
    }
    return filas;
  });
});

afterAll(async () => {
  try {
    await owner.begin(async (tx) => {
      await tx`DELETE FROM auth.users WHERE id = ANY(${Object.values(ids)}::uuid[])`;
      await tx`DELETE FROM public.unidades_negocio WHERE id = ANY(${unidades.map(({ id }) => id)}::bigint[])`;
      await tx`DELETE FROM public.permisos WHERE codigo = ${permisoInventado}`;
    });
  } finally {
    await Promise.all([app.end(), owner.end()]);
  }
});

describe("contexto de usuario desde PostgreSQL", () => {
  it("RN-AUT-02 y RN-AUT-04: carga identidad, permisos y alcance del usuario activo", async () => {
    const resuelto = await crearResolverSesion(
      { verificar: async () => uuidDe<"Usuario">(ids.activo) },
      lector,
    )();
    expect(resuelto).not.toBeNull();
    expect(resuelto).toMatchObject({
      id: ids.activo,
      email: `${ids.activo}@example.invalid`,
      nombre: "Ana Pérez",
      perfil: "ADMIN",
      alcance: { tipo: "TODAS" },
      empleadoId: null,
    });
    expect(resuelto?.permisos.has("organizacion:administrar")).toBe(true);
    // Un permiso que no existe en el código no se incorpora al contexto.
    expect([...(resuelto?.permisos ?? [])]).not.toContain(permisoInventado);
  });

  it("RN-AUT-04: un jefe de unidad recibe solo las unidades asignadas", async () => {
    const contexto = await lector.cargar(uuidDe<"Usuario">(ids.jefe), null);
    expect(contexto?.contexto.perfil).toBe("JEFE_UNIDAD");
    expect(contexto?.contexto.alcance).toEqual({
      tipo: "UNIDADES",
      unidades: unidades
        .filter((unidad) => !unidad.codigo.startsWith("C-"))
        .map((unidad) => Number(unidad.id)),
    });
  });

  it("RN-AUT-02: el resolver rechaza al usuario inactivo aunque exista", async () => {
    const cargado = await lector.cargar(uuidDe<"Usuario">(ids.inactivo), null);
    expect(cargado?.activo).toBe(false);
    await expect(crearResolverSesion(
      { verificar: async () => uuidDe<"Usuario">(ids.inactivo) },
      lector,
    )()).resolves.toBeNull();
  });

  it("devuelve nulo para una identidad inexistente y no permite leer identidad directamente", async () => {
    await expect(lector.cargar(uuidDe<"Usuario">(randomUUID()), null)).resolves.toBeNull();
    await expect(app`SELECT id FROM public.usuarios LIMIT 1`).rejects.toThrow(/permission denied/i);
    await expect(app`SELECT id FROM public.permisos LIMIT 1`).rejects.toThrow(/permission denied/i);
  });
});
