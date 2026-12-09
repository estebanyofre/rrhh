import { randomInt, randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearCambiarUnidadEmpleado } from "@/application/personal/CambiarUnidadEmpleado";
import { DrizzleRegistroEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleRegistroEmpleados";
import { DrizzleLectorEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleLectorEmpleados";
import { crearConsultarLegajo } from "@/application/personal/ConsultarLegajo";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

it("UC-09 · RN-EMP-06: cambia de unidad en una transacción y no admite vigencias solapadas", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const local = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !local(ownerUrl) || !local(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 2, prepare: false });
  const prefijo = `UC09-${randomUUID()}`;
  let empleadoId: number | undefined;
  try {
    const fixture = await owner.begin(async (tx) => {
      const [forma] = await tx`
        select f.id, f.empresa_id from public.formas_pago f join public.empresas e on e.id = f.empresa_id
        where f.codigo = 'DEPENDENCIA_100' and e.nombre = 'RRHH Demo S.A.'
      `;
      if (!forma) throw new Error("Falta la empresa de prueba");
      const [origen, destino] = await tx`
        insert into public.unidades_negocio (empresa_id, codigo, nombre)
        values (${forma.empresa_id}, ${`${prefijo}-ORIGEN`}, 'Origen'),
               (${forma.empresa_id}, ${`${prefijo}-DESTINO`}, 'Destino') returning id
      `;
      const [empleado] = await tx`
        insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
        values (${String(randomInt(10_000_000, 90_000_000))}, 'Ana', ${prefijo}, '2028-01-01', ${forma.id})
        returning id
      `;
      if (!origen || !destino || !empleado) throw new Error("Faltan datos de UC-09");
      await tx`insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
        values (${empleado.id}, ${origen.id}, '2028-01-01')`;
      return { empleado: Number(empleado.id), origen: String(origen.id), destino: Number(destino.id) };
    });
    empleadoId = fixture.empleado;
    const db = drizzle(app);
    const cambiar = crearCambiarUnidadEmpleado(new DrizzleRegistroEmpleados(db));
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const datos = {
      empleadoId: idDe<"Empleado">(fixture.empleado), unidadId: idDe<"UnidadNegocio">(fixture.destino),
      vigenteDesde: "2028-03-01",
    };
    const historial = async () => [...await owner`
      select unidad_negocio_id::text as unidad, vigente_desde::text as desde, vigente_hasta::text as hasta
      from public.empleado_unidad_negocio where empleado_id = ${fixture.empleado} order by vigente_desde
    `];
    await expect(cambiar(actor, { ...datos, vigenteDesde: "2028-01-01" }))
      .rejects.toMatchObject({ codigo: "EMP-VIGENCIA-SOLAPADA" });
    await expect(cambiar(actor, { ...datos, unidadId: idDe<"UnidadNegocio">(Number.MAX_SAFE_INTEGER) }))
      .rejects.toMatchObject({ codigo: "EMP-UNIDAD-NO-DISPONIBLE" });
    expect(await historial()).toEqual([{ unidad: fixture.origen, desde: "2028-01-01", hasta: null }]);

    const revertir = new Error("Retirar la restricción de prueba");
    await expect(owner.begin(async (tx) => {
      await tx`alter table public.empleado_unidad_negocio add constraint uc09_fallo_de_prueba
        check (motivo is distinct from 'UC09-forzar-fallo') not valid`;
      await tx`select set_config('app.usuario_id', ${actor.id}, true)`;
      await expect(tx.savepoint(async (sp) => {
        await sp`select private.cambiar_unidad_empleado(
          ${fixture.empleado}, ${fixture.destino}, date '2028-03-01', 'UC09-forzar-fallo'
        )`;
      })).rejects.toMatchObject({ code: "23514", constraint_name: "uc09_fallo_de_prueba" });
      const vigente = await tx`
        select unidad_negocio_id::text as unidad, vigente_hasta as hasta
        from public.empleado_unidad_negocio where empleado_id = ${fixture.empleado}
      `;
      expect([...vigente]).toEqual([{ unidad: fixture.origen, hasta: null }]);
      throw revertir;
    })).rejects.toBe(revertir);

    const intentos = await Promise.allSettled([cambiar(actor, datos), cambiar(actor, datos)]);
    expect(intentos.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(intentos).toContainEqual({ status: "rejected", reason: expect.objectContaining({ codigo: "EMP-VIGENCIA-SOLAPADA" }) });
    expect(await historial()).toEqual([
      { unidad: fixture.origen, desde: "2028-01-01", hasta: "2028-02-29" },
      { unidad: String(fixture.destino), desde: "2028-03-01", hasta: null },
    ]);
    expect((await crearConsultarLegajo(new DrizzleLectorEmpleados(db))(actor, datos.empleadoId, true))?.historia)
      .toEqual([
        expect.objectContaining({ nombre: "Destino", desde: "2028-03-01", hasta: null }),
        expect.objectContaining({ nombre: "Origen", desde: "2028-01-01", hasta: "2028-02-29" }),
      ]);
    await expect(owner`insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde, vigente_hasta)
      values (${fixture.empleado}, ${fixture.origen}, '2028-02-29', '2028-03-01')`)
      .rejects.toMatchObject({ code: "23P01" });
  } finally {
    try {
      if (empleadoId !== undefined) await owner`delete from public.empleados where id = ${empleadoId}`;
      await owner`delete from public.unidades_negocio where codigo in (${`${prefijo}-ORIGEN`}, ${`${prefijo}-DESTINO`})`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
