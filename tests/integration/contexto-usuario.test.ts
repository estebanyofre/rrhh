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
const empresaNombre = `Contexto ${randomUUID()}`;
const perfilesCreados: string[] = [];
const permisosCreados: string[] = [];
const mappingsInsertados: { perfilId: string; permisoId: string }[] = [];
let empresaId: string | undefined;
let unidades: { id: string; codigo: string }[] = [];

async function asegurarPerfil(codigo: string) {
  const creados = await owner`INSERT INTO public.perfiles (codigo, nombre)
    VALUES (${codigo}, ${codigo}) ON CONFLICT (codigo) DO NOTHING RETURNING id`;
  const [fila] = creados.length
    ? creados
    : await owner`SELECT id FROM public.perfiles WHERE codigo = ${codigo}`;
  if (!fila) throw new Error(`No se pudo preparar el perfil ${codigo}`);
  if (creados.length) perfilesCreados.push(fila.id);
  return fila.id as string;
}

async function asegurarPermiso(codigo: string) {
  const modulo = codigo.split(":")[0] ?? codigo;
  const creados = await owner`INSERT INTO public.permisos (codigo, modulo, nombre)
    VALUES (${codigo}, ${modulo}, ${codigo}) ON CONFLICT (codigo) DO NOTHING RETURNING id`;
  const [fila] = creados.length
    ? creados
    : await owner`SELECT id FROM public.permisos WHERE codigo = ${codigo}`;
  if (!fila) throw new Error(`No se pudo preparar el permiso ${codigo}`);
  if (creados.length) permisosCreados.push(fila.id);
  return fila.id as string;
}

async function asignarPermiso(perfilId: string, permisoId: string) {
  const insertados = await owner`INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
    VALUES (${perfilId}, ${permisoId}) ON CONFLICT DO NOTHING RETURNING permiso_id`;
  if (insertados.length) mappingsInsertados.push({ perfilId, permisoId });
}

beforeAll(async () => {
  const admin = await asegurarPerfil("ADMIN");
  const jefe = await asegurarPerfil("JEFE_UNIDAD");
  const permisoOrganizacion = await asegurarPermiso("organizacion:administrar");
  const permisoFaltas = await asegurarPermiso("faltas:registrar");
  const permisoInventado = await asegurarPermiso("prueba:inventado");
  await asignarPermiso(admin, permisoOrganizacion);
  await asignarPermiso(admin, permisoInventado);
  await asignarPermiso(jefe, permisoFaltas);

  for (const id of Object.values(ids)) {
    await owner`INSERT INTO auth.users (id, email) VALUES (${id}, ${`${id}@example.invalid`})`;
  }
  await owner`INSERT INTO public.usuarios (id, email, nombres, apellido, perfil_id, activo) VALUES
    (${ids.activo}, ${`${ids.activo}@example.invalid`}, 'Ana', 'Pérez', ${admin}, true),
    (${ids.inactivo}, ${`${ids.inactivo}@example.invalid`}, 'Beto', 'Gómez', ${admin}, false),
    (${ids.jefe}, ${`${ids.jefe}@example.invalid`}, 'Carla', 'Díaz', ${jefe}, true)`;

  const empresas = await owner`INSERT INTO public.empresas (nombre)
    VALUES (${empresaNombre}) RETURNING id`;
  empresaId = empresas[0]?.id;
  if (!empresaId) throw new Error("No se creó la empresa de prueba");
  const filas = await owner`INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre) VALUES
    (${empresaId}, ${`A-${empresaNombre}`}, 'Unidad A'),
    (${empresaId}, ${`B-${empresaNombre}`}, 'Unidad B'),
    (${empresaId}, ${`C-${empresaNombre}`}, 'Unidad C') RETURNING id, codigo`;
  unidades = filas.map((fila) => ({ id: fila.id as string, codigo: fila.codigo as string }));
  const asignadas = unidades.filter((unidad) => !unidad.codigo.startsWith("C-"));
  for (const unidad of asignadas) {
    await owner`INSERT INTO public.usuario_unidad_negocio (usuario_id, unidad_negocio_id)
      VALUES (${ids.jefe}, ${unidad.id})`;
  }
});

afterAll(async () => {
  try {
    await owner`DELETE FROM auth.users WHERE id = ANY(${Object.values(ids)}::uuid[])`;
    if (empresaId) {
      await owner`DELETE FROM public.unidades_negocio WHERE empresa_id = ${empresaId}`;
      await owner`DELETE FROM public.formas_pago WHERE empresa_id = ${empresaId}`;
      await owner`DELETE FROM public.empresas WHERE id = ${empresaId}`;
    }
    for (const mapping of mappingsInsertados) {
      await owner`DELETE FROM public.perfil_permisos
        WHERE perfil_id = ${mapping.perfilId} AND permiso_id = ${mapping.permisoId}`;
    }
    for (const id of permisosCreados) {
      await owner`DELETE FROM public.permisos WHERE id = ${id}`;
    }
    for (const id of perfilesCreados) {
      await owner`DELETE FROM public.perfiles WHERE id = ${id}`;
    }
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
    expect([...(resuelto?.permisos ?? [])]).not.toContain("prueba:inventado");
  });

  it("RN-AUT-04: un jefe de unidad recibe solo las unidades asignadas", async () => {
    const contexto = await lector.cargar(uuidDe<"Usuario">(ids.jefe));
    expect(contexto?.contexto.perfil).toBe("JEFE_UNIDAD");
    expect(contexto?.contexto.alcance).toEqual({
      tipo: "UNIDADES",
      unidades: unidades
        .filter((unidad) => !unidad.codigo.startsWith("C-"))
        .map((unidad) => Number(unidad.id)),
    });
  });

  it("RN-AUT-02: el resolver rechaza al usuario inactivo aunque exista", async () => {
    const cargado = await lector.cargar(uuidDe<"Usuario">(ids.inactivo));
    expect(cargado?.activo).toBe(false);
    await expect(crearResolverSesion(
      { verificar: async () => uuidDe<"Usuario">(ids.inactivo) },
      lector,
    )()).resolves.toBeNull();
  });

  it("devuelve nulo para una identidad inexistente y no permite leer identidad directamente", async () => {
    await expect(lector.cargar(uuidDe<"Usuario">(randomUUID()))).resolves.toBeNull();
    await expect(app`SELECT id FROM public.usuarios LIMIT 1`).rejects.toThrow(/permission denied/i);
    await expect(app`SELECT id FROM public.permisos LIMIT 1`).rejects.toThrow(/permission denied/i);
  });
});
