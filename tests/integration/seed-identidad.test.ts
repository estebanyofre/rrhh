import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { CODIGOS_DE_PERMISO, PERMISOS_POR_PERFIL, type CodigoPermiso } from "@/domain/identidad/Permiso";
import { CODIGOS_DE_PERFIL } from "@/domain/identidad/Perfil";

const url = process.env.DATABASE_URL_TEST;
if (!url) throw new Error("DATABASE_URL_TEST es obligatoria");
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) {
  throw new Error("La prueba del seed requiere una base local");
}

const db = postgres(url, { max: 1, prepare: false });
afterAll(() => db.end());

describe("seed de identidad", () => {
  it("RN-AUT-07: la base tiene exactamente los perfiles y permisos del código", async () => {
    const perfiles = await db`SELECT codigo, es_sistema FROM public.perfiles ORDER BY codigo`;
    expect(perfiles.map((fila) => fila.codigo).sort()).toEqual([...CODIGOS_DE_PERFIL].sort());
    expect(perfiles.every((fila) => fila.es_sistema)).toBe(true);

    const permisos = await db`SELECT codigo FROM public.permisos ORDER BY codigo`;
    expect(permisos.map((fila) => fila.codigo).sort()).toEqual([...CODIGOS_DE_PERMISO].sort());
  });

  it("la matriz perfil-permiso coincide con PERMISOS_POR_PERFIL", async () => {
    const filas = await db`
      SELECT p.codigo AS perfil, pm.codigo AS permiso
      FROM public.perfil_permisos pp
      JOIN public.perfiles p ON p.id = pp.perfil_id
      JOIN public.permisos pm ON pm.id = pp.permiso_id`;
    const enLaBase = new Map<string, CodigoPermiso[]>();
    for (const fila of filas) {
      enLaBase.set(fila.perfil, [...(enLaBase.get(fila.perfil) ?? []), fila.permiso]);
    }
    for (const perfil of CODIGOS_DE_PERFIL) {
      expect((enLaBase.get(perfil) ?? []).sort()).toEqual([...PERMISOS_POR_PERFIL[perfil]].sort());
    }
    expect([...enLaBase.keys()].sort()).toEqual([...CODIGOS_DE_PERFIL].sort());
  });
});
