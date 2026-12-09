import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearAltaCategoria } from "@/application/personal/CrearCategoria";
import { empresaId } from "@/domain/shared/Ids";
import { DrizzleRegistroCategorias } from "@/infrastructure/persistence/drizzle/DrizzleRegistroCategorias";
import { unUsuario } from "@/testing/usuario";

it("UC-10 · RN-CAT-06: guarda categoría y primer precio juntos y revierte el alta si el importe no es positivo", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const local = (url: string) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !local(ownerUrl) || !local(appUrl)) throw new Error("Se requiere PostgreSQL local");
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const prefijo = `CAT-${randomUUID()}`;
  try {
    const [empresa] = await owner`select id from public.empresas where nombre = 'RRHH Demo S.A.'`;
    if (!empresa) throw new Error("Falta la empresa local del seed");
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const registro = new DrizzleRegistroCategorias(drizzle(app));
    const datos = {
      empresaId: empresaId(Number(empresa.id)), codigo: prefijo, nombre: "Técnico", modalidad: "HORARIA" as const,
      importeCentavos: 350_025, vigenteDesde: "2027-01-01",
    };
    const id = await crearAltaCategoria(registro)(actor, datos);
    const [fila] = await owner`
      select c.codigo, c.modalidad, p.importe::text, p.vigente_desde::text, p.vigente_hasta
      from public.categorias c join public.categoria_precios p on p.categoria_id = c.id
      where c.id = ${id}
    `;
    expect(fila).toMatchObject({
      codigo: prefijo, modalidad: "HORARIA", importe: "3500.25",
      vigente_desde: "2027-01-01", vigente_hasta: null,
    });
    for (const importeCentavos of [0, -1]) {
      const codigo = `${prefijo}-${importeCentavos}`;
      await expect(registro.registrarConPrimerPrecio(actor, { ...datos, codigo, importeCentavos }))
        .rejects.toMatchObject({ cause: { code: "23514", constraint_name: "categoria_precios_importe_positivo" } });
      expect(await owner`select id from public.categorias where codigo = ${codigo}`).toHaveLength(0);
    }
  } finally {
    try {
      await owner`delete from public.categorias where codigo like ${`${prefijo}%`}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
