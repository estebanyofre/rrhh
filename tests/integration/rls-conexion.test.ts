import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";

const ownerUrl = process.env.DATABASE_URL_TEST;
const appUrl = process.env.DATABASE_URL_TEST_RRHH;
if (!ownerUrl || !appUrl) {
  throw new Error("DATABASE_URL_TEST y DATABASE_URL_TEST_RRHH son obligatorias");
}

// Los fixtures se crean y eliminan solo en una base local explícita.
for (const url of [ownerUrl, appUrl]) {
  const parsed = new URL(url);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)) {
    throw new Error("La prueba de RLS requiere una base local");
  }
}
if (new URL(appUrl).username !== "rrhh_app") {
  throw new Error("DATABASE_URL_TEST_RRHH debe conectarse como rrhh_app");
}
if (new URL(ownerUrl).port !== new URL(appUrl).port || new URL(ownerUrl).pathname !== new URL(appUrl).pathname) {
  throw new Error("Las conexiones deben apuntar a la misma base local");
}

const admin = postgres(ownerUrl, { max: 1, prepare: false });
const app = postgres(appUrl, { max: 1, prepare: false });
const usuarioId = randomUUID();
const perfilCodigo = `TEST_${randomUUID()}`;
const email = `${usuarioId}@example.invalid`;
let perfilId: string | undefined;
let empresaId: string | undefined;

beforeAll(async () => {
  // Los fixtures se registran en una transacción y se limpian por sus IDs.
  await admin.begin(async (tx) => {
    await tx`INSERT INTO auth.users (id, email) VALUES (${usuarioId}, ${email})`;
    const perfiles = await tx`INSERT INTO public.perfiles (codigo, nombre)
      VALUES (${perfilCodigo}, 'Prueba de RLS') RETURNING id`;
    perfilId = perfiles[0]?.id;
    if (!perfilId) throw new Error("No se pudo crear el perfil de prueba");
    await tx`INSERT INTO public.usuarios (id, email, perfil_id)
      VALUES (${usuarioId}, ${email}, ${perfilId})`;
    const empresas = await tx`INSERT INTO public.empresas (nombre)
      VALUES (${perfilCodigo}) RETURNING id`;
    empresaId = empresas[0]?.id;
    if (!empresaId) throw new Error("No se pudo crear la empresa de prueba");
  });
});

afterAll(async () => {
  try {
    if (perfilId) {
      const perfilAEliminar = perfilId;
      const empresaAEliminar = empresaId ?? null;
      await admin.begin(async (tx) => {
        await tx`DELETE FROM auth.users WHERE id = ${usuarioId}`;
        await tx`DELETE FROM public.perfiles WHERE id = ${perfilAEliminar} AND codigo = ${perfilCodigo}`;
        await tx`DELETE FROM public.formas_pago WHERE empresa_id IN
          (SELECT id FROM public.empresas WHERE id = ${empresaAEliminar} AND nombre = ${perfilCodigo})`;
        await tx`DELETE FROM public.empresas WHERE id = ${empresaAEliminar} AND nombre = ${perfilCodigo}`;
      });
    }
  } finally {
    await Promise.all([app.end(), admin.end()]);
  }
});

describe("RLS con conexión real de rrhh_app", () => {
  it("identifica el rol conectado y niega el acceso sin contexto", async () => {
    const [sesion] = await app`SELECT current_user AS rol, session_user AS sesion`;
    expect(sesion).toMatchObject({ rol: "rrhh_app", sesion: "rrhh_app" });
    const [resultado] = await app`SELECT count(*)::int AS total FROM public.empresas`;
    expect(resultado?.total).toBe(0);
  });

  it("evalúa el usuario activo y deniega su acceso inmediatamente al desactivarlo", async () => {
    if (!empresaId) throw new Error("Falta la empresa de prueba");
    const empresaDePrueba = empresaId;
    const comprobar = () => app.begin(async (tx) => {
      await tx`SELECT set_config('app.usuario_id', ${usuarioId}, true)`;
      const [resultado] = await tx`SELECT count(*)::int AS total
        FROM public.empresas WHERE id = ${empresaDePrueba}`;
      return resultado?.total;
    });
    expect(await comprobar()).toBe(1);
    await admin`UPDATE public.usuarios SET activo = false WHERE id = ${usuarioId}`;
    expect(await comprobar()).toBe(0);
  });
});
