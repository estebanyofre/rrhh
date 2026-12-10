import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { DrizzleInicio } from "@/infrastructure/persistence/drizzle/DrizzleInicio";
import { unUsuario } from "@/testing/usuario";

it("T6.2: Inicio usa las vistas y acota los datos operativos por perfil con rrhh_app", async () => {
  const url = process.env.DATABASE_URL_TEST_RRHH;
  if (!url || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname) || new URL(url).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app.");
  }
  const conexion = postgres(url, { max: 1, prepare: false });
  const consulta = new DrizzleInicio(drizzle(conexion));
  const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
  const finanzas = unUsuario({ perfil: "FINANZAS", id: "00000000-0000-4000-8000-000000000103" });
  const jefe = unUsuario({ perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104" });
  const empleado = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });
  try {
    const resumen = await consulta.consultar(rrhh, "2026-12", null);
    expect(resumen?.serie).toHaveLength(12);
    expect(resumen?.indicadores.serie.at(-1)?.mes).toBe("2026-12-01");
    expect(resumen?.faltasPendientes).toEqual(expect.any(Number));
    const resumenFinanzas = await consulta.consultar(finanzas, "2026-12", null);
    expect(resumenFinanzas?.faltasPendientes).toBeNull();
    expect(resumenFinanzas?.indicadores.serie.every(({ ausentismo }) => ausentismo === null)).toBe(true);
    const resumenJefe = await consulta.consultar(jefe, "2026-12", null);
    expect(resumenJefe?.planilla).toBeNull();
    expect(resumenJefe?.indicadores.masa).toEqual([]);
    const propia = new Set(resumenJefe?.unidades.map((u) => u.id));
    const ajena = resumen?.unidades.find((u) => !propia.has(u.id));
    if (!ajena) throw new Error("El seed debe incluir una unidad ajena al jefe.");
    expect(await consulta.consultar(jefe, "2026-12", ajena.id)).toBeNull();
    expect(resumenJefe?.distribucion.every(({ id }) => propia.has(id))).toBe(true);
    expect(await consulta.consultar(empleado, "2026-12", null)).toBeNull();
  } finally {
    await conexion.end();
  }
});
