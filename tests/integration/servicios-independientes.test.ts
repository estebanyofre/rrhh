import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearGenerarPlanilla } from "@/application/liquidacion/GenerarPlanilla";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleGeneracionPlanilla } from "@/infrastructure/persistence/drizzle/DrizzleGeneracionPlanilla";
import { unUsuario } from "@/testing/usuario";

it("TK-75 · RN-MIX-02/04: la generación bloquea la forma mixta sin validar y genera tras validar", async () => {
  const url = process.env.DATABASE_URL_TEST;
  const urlApp = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (valor: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname);
  if (!url || !urlApp || !esLocal(url) || !esLocal(urlApp) || new URL(urlApp).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local.");
  }
  const conexion = postgres(url, { max: 1 });
  const app = postgres(urlApp, { max: 1, prepare: false });
  const db = drizzle(conexion);
  const dni = String(randomInt(10_000_000, 89_000_000));
  const nombreEmpresa = `Prueba TK-75 ${dni}`;
  try {
    const { empleado, empresa, periodo } = await db.transaction(async (tx) => {
      const [empresa] = await tx.execute(sql`insert into public.empresas (nombre) values (${nombreEmpresa}) returning id`);
      if (!empresa) throw new Error("No se creó la empresa.");
      const [unidad] = await tx.execute(sql`
        insert into public.unidades_negocio (empresa_id, codigo, nombre) values (${empresa.id}, 'T75', 'Unidad TK75') returning id
      `);
      if (!unidad) throw new Error("No se creó la unidad.");
      const [categoria] = await tx.execute(sql`
        insert into public.categorias (empresa_id, codigo, nombre, modalidad)
        values (${empresa.id}, 'T75', 'Mensual', 'MENSUAL') returning id
      `);
      if (!categoria) throw new Error("No se creó la categoría.");
      await tx.execute(sql`
        insert into public.categoria_precios (categoria_id, importe, vigente_desde)
        values (${categoria.id}, 3000, '2050-04-01')
      `);
      const [empleado] = await tx.execute(sql`
        insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, cuit_cuil, alias_bancario)
        select ${dni}, 'Dudoso', 'Mixto TK75', '2050-04-01', f.id, ${`20${dni}2`}, 'prueba.tk75'
        from public.formas_pago f where empresa_id = ${empresa.id} and porcentaje_rd = 50 returning id
      `);
      if (!empleado) throw new Error("No se creó el empleado mixto.");
      await tx.execute(sql`
        insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
        values (${empleado.id}, ${unidad.id}, '2050-04-01')
      `);
      await tx.execute(sql`
        insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
        values (${empleado.id}, ${categoria.id}, '2050-04-01')
      `);
      const [periodo] = await tx.execute(sql`
        insert into public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
        values (${empresa.id}, 2050, 4, '2050-04-01', '2050-04-30') returning id
      `);
      if (!periodo) throw new Error("No se creó el período.");
      return { empleado, empresa, periodo };
    });

    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102", empresaId: Number(empresa.id) });
    await db.execute(sql`
      insert into public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
      select ${empresa.id}, ${actor.id}, id, true, 'ACTIVA' from public.perfiles where codigo = 'RRHH'
    `);
    const generar = crearGenerarPlanilla(new DrizzleGeneracionPlanilla(drizzle(app)));
    const periodoId = idDe<"PeriodoLiquidacion">(Number(periodo.id));

    await expect(generar(actor, periodoId)).rejects.toMatchObject({ codigo: "MIX-FORMA-SIN-VALIDACION" });

    await db.execute(sql`
      insert into public.validaciones_servicio_independiente (empleado_id, vigente_desde, fuente, registrado_por)
      values (${empleado.id}, '2050-01-01', 'Dictamen estudio TK75', ${actor.id})
    `);
    const resumen = await generar(actor, periodoId);
    expect(resumen.bloqueadas).toBe(0);
  } finally {
    try {
      await conexion.begin(async (tx) => {
        const [empresa] = await tx`select id from public.empresas where nombre = ${nombreEmpresa}`;
        if (!empresa) return;
        await tx`update public.planillas set estado = 'BORRADOR' where estado = 'ENVIADA_A_FINANZAS'
          and periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})`;
        await tx`delete from public.planillas where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})`;
        await tx`delete from public.periodos_liquidacion where empresa_id = ${empresa.id}`;
        await tx`delete from public.faltas where empleado_id in (select id from public.empleados where dni = ${dni})`;
        await tx`delete from public.pagos_servicio_independiente where empresa_id = ${empresa.id}`;
        await tx`delete from public.validaciones_servicio_independiente where empleado_id in (select id from public.empleados where dni = ${dni})`;
        await tx`delete from public.solicitudes_licencia where empleado_id in (select id from public.empleados where dni = ${dni})`;
        await tx`delete from public.empleados where dni = ${dni}`;
        await tx`delete from public.usuario_unidad_negocio
          where unidad_negocio_id in (select id from public.unidades_negocio where empresa_id = ${empresa.id})`;
        await tx`delete from public.empresa_usuarios where empresa_id = ${empresa.id}`;
        await tx`delete from public.unidades_negocio where empresa_id = ${empresa.id}`;
        await tx`delete from public.categorias where empresa_id = ${empresa.id}`;
        await tx`delete from public.tipos_falta where empresa_id = ${empresa.id}`;
        await tx`delete from public.niveles_sancion where empresa_id = ${empresa.id}`;
        await tx`delete from public.formas_pago where empresa_id = ${empresa.id}`;
        await tx`delete from public.conceptos where empresa_id = ${empresa.id}`;
        await tx`delete from public.escalas_antiguedad where empresa_id = ${empresa.id}`;
        await tx`delete from public.recibos_entregas where recibo_id in (select id from public.recibos_emitidos where empresa_id = ${empresa.id})`;
        await tx`delete from public.recibos_emitidos where empresa_id = ${empresa.id}`;
        await tx`delete from public.tipos_licencia where empresa_id = ${empresa.id}`;
        await tx`delete from public.empresas where id = ${empresa.id}`;
      });
    } finally {
      await Promise.all([conexion.end(), app.end()]);
    }
  }
});
