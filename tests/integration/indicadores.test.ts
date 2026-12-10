import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearConsultarIndicadores } from "@/application/indicadores/ConsultarIndicadores";
import { crearExportarIndicadores } from "@/application/indicadores/ExportarIndicadores";
import { leerFiltrosIndicadores } from "@/application/indicadores/FiltrosIndicadores";
import { DrizzleIndicadores } from "@/infrastructure/persistence/drizzle/DrizzleIndicadores";
import { unUsuario } from "@/testing/usuario";

it("UC-36 · RN-KPI-05: consulta las vistas y presenta solo los bloques y las unidades autorizados", async () => {
  const url = process.env.DATABASE_URL_TEST_RRHH;
  if (!url || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname) || new URL(url).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app.");
  }
  const conexion = postgres(url, { max: 1, prepare: false });
  try {
    const consultar = crearConsultarIndicadores(new DrizzleIndicadores(drizzle(conexion)));
    const exportar = crearExportarIndicadores(consultar);
    const filtros = leerFiltrosIndicadores({ periodo: "trimestre", mes: "2026-12" }, "2026-12");
    const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const finanzas = unUsuario({ perfil: "FINANZAS", id: "00000000-0000-4000-8000-000000000103" });
    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104" });
    const empleado = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });
    const todos = await consultar(rrhh, filtros);
    expect(todos.bloques.map((b) => b.id)).toEqual(["sueldos", "disciplina", "vacaciones"]);
    expect((await consultar(finanzas, filtros)).bloques.map((b) => b.id)).toEqual(["sueldos", "vacaciones"]);
    const propios = await consultar(jefe, filtros);
    expect(propios.bloques.map((b) => b.id)).toEqual(["disciplina", "vacaciones"]);
    const ajena = todos.opciones.unidades.find((u) => !propios.opciones.unidades.some((propia) => propia.id === u.id));
    if (!ajena) throw new Error("Se requiere una unidad ajena al jefe.");
    const intento = await consultar(jefe, { ...filtros, unidad: ajena.id });
    expect(intento.bloques.every((b) => b.unidades.length === 0 && b.tendencia.length === 0)).toBe(true);
    expect(() => consultar(empleado, filtros)).toThrow("AUT-SIN-PERMISO");
    const unidad = todos.opciones.unidades[0];
    if (!unidad) throw new Error("Se requiere una unidad de demostración.");
    const csv = await exportar(rrhh, { ...filtros, unidad: unidad.id }, "disciplina");
    const filas = csv.trim().split("\r\n").slice(1);
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.every((fila) => fila.startsWith(`disciplina,trimestre,2026-10-01,2027-01-01,${unidad.id},`))).toBe(true);
    await expect(exportar(rrhh, { ...filtros, unidad: Number.MAX_SAFE_INTEGER }, "disciplina"))
      .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
    await expect(exportar(finanzas, filtros, "disciplina")).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await expect(exportar(jefe, filtros, "disciplina")).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  } finally {
    await conexion.end();
  }
});
