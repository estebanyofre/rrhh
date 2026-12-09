import { randomInt, randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearCambiarCategoriaEmpleado } from "@/application/personal/CambiarCategoriaEmpleado";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleRegistroEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleRegistroEmpleados";
import { unUsuario } from "@/testing/usuario";

it("UC-12 · RN-EMP-06/07: cierra y abre la categoría sin solapar ni dejar un cierre parcial", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const local = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !local(ownerUrl) || !local(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 2, prepare: false });
  const codigo = `UC12-${randomUUID()}`;
  try {
    const fixture = await owner.begin(async (tx) => {
      const [forma] = await tx`
        select f.id, f.empresa_id from public.formas_pago f join public.empresas e on e.id = f.empresa_id
        where f.codigo = 'DEPENDENCIA_100' and e.nombre = 'RRHH Demo S.A.'
      `;
      if (!forma) throw new Error("Falta la forma de pago local");
      const [origen, destino] = await tx`
        insert into public.categorias (empresa_id, codigo, nombre, modalidad)
        values (${forma.empresa_id}, ${`${codigo}-A`}, 'Inicial', 'MENSUAL'),
               (${forma.empresa_id}, ${`${codigo}-B`}, 'Nueva', 'MENSUAL') returning id
      `;
      const [empleado] = await tx`
        insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
        values (${String(randomInt(10_000_000, 90_000_000))}, 'Ana', ${codigo}, '2028-01-01', ${forma.id})
        returning id
      `;
      if (!origen || !destino || !empleado) throw new Error("Faltan datos de UC-12");
      await tx`insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
        values (${empleado.id}, ${origen.id}, '2028-01-01')`;
      return { empleado: Number(empleado.id), origen: String(origen.id), destino: Number(destino.id) };
    });
    const registro = new DrizzleRegistroEmpleados(drizzle(app));
    const cambiar = crearCambiarCategoriaEmpleado(registro);
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const datos = {
      empleadoId: idDe<"Empleado">(fixture.empleado), categoriaId: idDe<"Categoria">(fixture.destino),
      vigenteDesde: "2028-03-01",
    };
    await expect(cambiar(actor, { ...datos, vigenteDesde: "2028-01-01" }))
      .rejects.toMatchObject({ codigo: "EMP-VIGENCIA-SOLAPADA" });
    await expect(registro.cambiarCategoria(unUsuario({
      perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104",
    }), datos)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });

    const revertir = new Error("Retirar la restricción de prueba");
    await expect(owner.begin(async (tx) => {
      await tx`alter table public.empleado_categorias add constraint uc12_fallo_de_prueba
        check (motivo is distinct from 'UC12-forzar-fallo') not valid`;
      await tx`select set_config('app.usuario_id', ${actor.id}, true)`;
      await expect(tx.savepoint(async (sp) => {
        await sp`select private.cambiar_categoria_empleado(
          ${fixture.empleado}, ${fixture.destino}, date '2028-03-01', 'UC12-forzar-fallo'
        )`;
      })).rejects.toMatchObject({ code: "23514", constraint_name: "uc12_fallo_de_prueba" });
      expect([...await tx`
        select categoria_id::text as categoria, vigente_hasta as hasta
        from public.empleado_categorias where empleado_id = ${fixture.empleado}
      `]).toEqual([{ categoria: fixture.origen, hasta: null }]);
      throw revertir;
    })).rejects.toBe(revertir);

    const intentos = await Promise.allSettled([cambiar(actor, datos), cambiar(actor, datos)]);
    expect(intentos.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(intentos).toContainEqual({ status: "rejected", reason: expect.objectContaining({ codigo: "EMP-VIGENCIA-SOLAPADA" }) });
    expect([...await owner`
      select categoria_id::text as categoria, vigente_desde::text as desde, vigente_hasta::text as hasta
      from public.empleado_categorias where empleado_id = ${fixture.empleado} order by vigente_desde
    `]).toEqual([
      { categoria: fixture.origen, desde: "2028-01-01", hasta: "2028-02-29" },
      { categoria: String(fixture.destino), desde: "2028-03-01", hasta: null },
    ]);
    await expect(owner`insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde, vigente_hasta)
      values (${fixture.empleado}, ${fixture.origen}, '2028-02-29', '2028-03-01')`)
      .rejects.toMatchObject({ code: "23P01" });
  } finally {
    try {
      await owner`delete from public.empleados where apellido = ${codigo}`;
      await owner`delete from public.categorias where codigo in (${`${codigo}-A`}, ${`${codigo}-B`})`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
