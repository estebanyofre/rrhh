import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import postgres from "postgres";

it("RN-CAT-07: PostgreSQL permite cerrar un precio y rechaza editarlo o borrarlo después", async () => {
  const url = process.env.DATABASE_URL_TEST;
  if (!url || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname)) {
    throw new Error("Se requiere PostgreSQL local");
  }
  const sql = postgres(url, { max: 1 });
  const revertirPrueba = new Error("Revertir fixture de historial");
  try {
    await expect(sql.begin(async (tx) => {
      const [empresa] = await tx`insert into public.empresas (nombre) values ('Prueba de precios') returning id`;
      if (!empresa) throw new Error("No se creó la empresa de prueba");
      const [categoria] = await tx`
        insert into public.categorias (empresa_id, codigo, nombre, modalidad)
        values (${empresa.id}, ${randomUUID()}, 'Técnico', 'HORARIA') returning id
      `;
      if (!categoria) throw new Error("No se creó la categoría de prueba");
      const [precio] = await tx`
        insert into public.categoria_precios (categoria_id, importe, vigente_desde)
        values (${categoria.id}, 3500.25, '2027-01-01') returning id
      `;
      if (!precio) throw new Error("No se creó el precio de prueba");
      await expect(tx.savepoint(async (sp) => {
        await sp`
          update public.categoria_precios set importe = 4000, vigente_hasta = '2027-01-31'
          where id = ${precio.id}
        `;
      })).rejects.toMatchObject({ message: "CAT-PRECIO-CERRADO" });
      // UC-10 / RN-CAT-07: el precio abierto se corrige en el lugar antes de cerrarlo.
      const [corregido] = await tx`
        update public.categoria_precios
        set importe = 3600.50, vigente_desde = '2027-02-01'
        where id = ${precio.id} returning importe::text, vigente_desde::text
      `;
      expect(corregido).toMatchObject({ importe: "3600.50", vigente_desde: "2027-02-01" });
      const [cerrado] = await tx`
        update public.categoria_precios set vigente_hasta = '2027-02-28'
        where id = ${precio.id} returning vigente_hasta::text
      `;
      expect(cerrado?.vigente_hasta).toBe("2027-02-28");

      await expect(tx.savepoint(async (sp) => {
        await sp`update public.categoria_precios set importe = 4000 where id = ${precio.id}`;
      })).rejects.toMatchObject({ message: "CAT-PRECIO-CERRADO" });
      await expect(tx.savepoint(async (sp) => {
        await sp`update public.categoria_precios set vigente_hasta = null where id = ${precio.id}`;
      })).rejects.toMatchObject({ message: "CAT-PRECIO-CERRADO" });
      await expect(tx.savepoint(async (sp) => {
        await sp`delete from public.categoria_precios where id = ${precio.id}`;
      })).rejects.toMatchObject({ message: "CAT-PRECIO-CERRADO" });
      await expect(tx.savepoint(async (sp) => {
        await sp`delete from public.categorias where id = ${categoria.id}`;
      })).rejects.toMatchObject({ message: "CAT-PRECIO-CERRADO" });

      const [persistido] = await tx`
        select importe::text, vigente_hasta::text from public.categoria_precios where id = ${precio.id}
      `;
      expect(persistido).toMatchObject({ importe: "3600.50", vigente_hasta: "2027-02-28" });
      throw revertirPrueba;
    })).rejects.toBe(revertirPrueba);
  } finally {
    await sql.end();
  }
});
