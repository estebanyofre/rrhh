import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearCambioPrecioCategoria } from "@/application/personal/CambiarPrecioCategoria";
import { DrizzleCambiosPrecio } from "@/infrastructure/persistence/drizzle/DrizzleCambiosPrecio";
import { DrizzleRegistroCategorias } from "@/infrastructure/persistence/drizzle/DrizzleRegistroCategorias";
import { unUsuario } from "@/testing/usuario";

it("UC-11 · RN-CAT-03/04/05: cierra el precio anterior, rechaza vigencias inválidas y revierte un alta fallida", async () => {
  const url = process.env.DATABASE_URL_TEST_RRHH;
  if (!url || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname) || new URL(url).username !== "rrhh_app") {
    throw new Error("Se requiere PostgreSQL local con rrhh_app");
  }
  const app = postgres(url, { max: 1, prepare: false });
  const revertir = new Error("Revertir fixture");
  const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
  try {
    await expect(drizzle(app).transaction(async (tx) => {
      const registro = new DrizzleRegistroCategorias(tx);
      const categoria = await registro.registrarConPrimerPrecio(actor, {
        codigo: randomUUID(), nombre: "Técnico", modalidad: "HORARIA",
        importeCentavos: 350_000, vigenteDesde: "2028-01-01",
      });
      const cambios = new DrizzleCambiosPrecio(tx);
      const cambiar = crearCambioPrecioCategoria(cambios);
      const datos = { categoriaId: categoria, vigenteDesde: "2028-03-01", importeCentavos: 400_025 };
      await expect(cambiar(actor, { ...datos, vigenteDesde: "2028-02-15" }))
        .rejects.toMatchObject({ codigo: "CAT-FECHA-NO-PRIMER-DIA" });
      await expect(cambiar(actor, { ...datos, vigenteDesde: "2028-01-01" }))
        .rejects.toMatchObject({ codigo: "CAT-VIGENCIA-SOLAPADA" });
      await expect(cambios.cambiar(actor, { ...datos, importeCentavos: 0 }))
        .rejects.toMatchObject({ cause: { code: "23514" } });
      const historial = () => tx.execute(sql`
        select importe::text, vigente_desde::text, vigente_hasta::text
        from public.categoria_precios where categoria_id = ${categoria} order by vigente_desde
      `);
      expect([...(await historial())]).toEqual([
        { importe: "3500.00", vigente_desde: "2028-01-01", vigente_hasta: null },
      ]);
      await cambiar(actor, datos);
      expect([...(await historial())]).toEqual([
        { importe: "3500.00", vigente_desde: "2028-01-01", vigente_hasta: "2028-02-29" },
        { importe: "4000.25", vigente_desde: "2028-03-01", vigente_hasta: null },
      ]);
      throw revertir;
    })).rejects.toBe(revertir);
  } finally {
    await app.end();
  }
});
