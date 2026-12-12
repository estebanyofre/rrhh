import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearGenerarPlanilla } from "@/application/liquidacion/GenerarPlanilla";
import { crearEditarLineaPlanilla } from "@/application/liquidacion/EditarLineaPlanilla";
import { crearTransicionarPlanilla } from "@/application/liquidacion/TransicionarPlanilla";
import { crearExcelPlanilla } from "@/infrastructure/exportacion/ExcelPlanilla";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleGeneracionPlanilla } from "@/infrastructure/persistence/drizzle/DrizzleGeneracionPlanilla";
import { DrizzleRegistroFaltas } from "@/infrastructure/persistence/drizzle/DrizzleRegistroFaltas";
import { unUsuario } from "@/testing/usuario";

it("UC-30/UC-31 · RN-LIQ-08/15/19/21/22 · RN-FAL-10: genera, edita y regenera con rrhh_app", async () => {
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
  const nombreEmpresa = `Prueba UC-30 ${dni}`;
  try {
    const { empleado, empresa, precio, periodo, unidad } = await db.transaction(async (tx) => {
      const [empresa] = await tx.execute(sql`insert into public.empresas (nombre) values (${nombreEmpresa}) returning id`);
      if (!empresa) throw new Error("No se creó la empresa.");
      const [unidad] = await tx.execute(sql`
        insert into public.unidades_negocio (empresa_id, codigo, nombre) values (${empresa.id}, 'T54', 'Unidad T5.4') returning id
      `);
      if (!unidad) throw new Error("No se creó la unidad.");
      const [categoria] = await tx.execute(sql`
        insert into public.categorias (empresa_id, codigo, nombre, modalidad)
        values (${empresa.id}, 'T54', 'Mensual', 'MENSUAL') returning id
      `);
      if (!categoria) throw new Error("No se creó la categoría.");
      const [precio] = await tx.execute(sql`
        insert into public.categoria_precios (categoria_id, importe, vigente_desde)
        values (${categoria.id}, 3000, '2050-04-01') returning id
      `);
      if (!precio) throw new Error("No se creó el precio.");
      const [empleado] = await tx.execute(sql`
        insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, cuit_cuil, alias_bancario)
        select ${dni}, 'Prueba', 'UC-30', '2050-04-01', f.id,
          ${`20${dni}2`}, 'prueba.uc30'
        from public.formas_pago f where empresa_id = ${empresa.id} and porcentaje_rd = 100 returning id
      `);
      if (!empleado) throw new Error("No se creó el empleado.");
      await tx.execute(sql`
        insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
        values (${empleado.id}, ${unidad.id}, '2020-01-01')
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
      return { empleado, empresa, precio, periodo, unidad };
    });
      const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
      const registro = new DrizzleGeneracionPlanilla(drizzle(app));
      const generar = crearGenerarPlanilla(registro);
      const editar = crearEditarLineaPlanilla(registro);
      const transicionar = crearTransicionarPlanilla(registro);
      const periodoId = idDe<"PeriodoLiquidacion">(Number(periodo.id));

      const primera = await generar(actor, periodoId);
      expect(primera.bloqueadas).toBe(0);
      const empleadoId = idDe<"Empleado">(Number(empleado.id));
      await editar(actor, periodoId, { empleadoId, tipo: "AJUSTE", descripcion: "Ajuste manual", centavos: 5000 });
      await db.execute(sql`
        insert into public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, estado_justificacion, justificacion)
        select ${empleado.id}, id, '2050-04-10', '2050-04-10', 'PENDIENTE_REVISION', 'Pendiente'
        from public.tipos_falta where empresa_id = ${empresa.id} and not descuenta_sueldo
        order by id limit 1
      `);

      const segunda = await generar(actor, periodoId);
      expect(segunda).toEqual({ planillaId: primera.planillaId, bloqueadas: 1, advertencias: 0 });
      const guardadas = await db.execute(sql`
        select l.estado, l.alertas, l.categoria_precio_id, d.descripcion, d.importe, p.total_neto_pagar
        from public.lineas_planilla l join public.lineas_conceptos d on d.linea_planilla_id = l.id
        join public.planillas p on p.id = l.planilla_id where l.planilla_id = ${primera.planillaId}
      `);
      expect([...guardadas]).toEqual([{
        estado: "BLOQUEADA", alertas: ["FALTAS_PENDIENTES"], categoria_precio_id: precio.id,
        descripcion: "Ajuste manual", importe: "50.00", total_neto_pagar: "3050.00",
      }]);
      const [vista] = await registro.consultar(actor, periodoId);
      expect(vista).toMatchObject({
        estado: "BORRADOR", neto: 3050, bloqueadas: 1,
        lineas: [{ alertas: ["FALTAS_PENDIENTES"], detalles: [{ descripcion: "Ajuste manual", importe: 50 }] }],
      });
      const ajeno = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });
      await expect(registro.consultar(ajeno, periodoId)).rejects.toThrow();
      const [formaMixta] = await db.execute(sql`
        select id from public.formas_pago where empresa_id = ${empresa.id} and porcentaje_rd = 50
      `);
      if (!formaMixta) throw new Error("No se encontró la forma mixta.");
      await expect(editar(ajeno, periodoId, { empleadoId, tipo: "AJUSTE", descripcion: "Ajeno", centavos: 100 }))
        .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
      await editar(actor, periodoId, { empleadoId, tipo: "AJUSTE", descripcion: "Descuento manual", centavos: -2000 });
      await editar(actor, periodoId, { empleadoId, tipo: "FORMA_PAGO", formaPagoId: Number(formaMixta.id) });
      await generar(actor, periodoId);
      const [editada] = await registro.consultar(actor, periodoId);
      expect(editada).toMatchObject({
        neto: 3030, netoRd: 1530, monotributo: 1500,
        lineas: [{ rd: 50, mt: 50, ajustes: 30, detalles: [
          { descripcion: "Ajuste manual", importe: 50 },
          { descripcion: "Descuento manual", importe: 20 },
        ] }],
      });
      await expect(transicionar(actor, periodoId, "ENVIAR")).rejects.toMatchObject({ codigo: "LIQ-LINEAS-BLOQUEADAS" });
      expect(await registro.exportar(actor, periodoId)).toBeNull();
      await db.execute(sql`update public.faltas set estado_justificacion = 'JUSTIFICADA' where empleado_id = ${empleado.id}`);
      await generar(actor, periodoId);
      await transicionar(actor, periodoId, "ENVIAR");
      await expect(generar(actor, periodoId)).rejects.toMatchObject({ codigo: "LIQ-PERIODO-DUPLICADO" });
      const finanzas = unUsuario({ perfil: "FINANZAS", id: "00000000-0000-4000-8000-000000000103" });
      await db.execute(sql`update public.empleados set alias_bancario = 'alias.nuevo' where id = ${empleado.id}`);
      const exportacion = await registro.exportar(finanzas, periodoId);
      expect(exportacion).toMatchObject({
        planilla: { estado: "ENVIADA_A_FINANZAS", neto: 3030 },
        pagos: [{ alias: "prueba.uc30" }],
      });
      expect(await registro.exportar(actor, periodoId)).toMatchObject({ pagos: null });
      if (!exportacion) throw new Error("No se obtuvo la exportación.");
      const xlsx = await crearExcelPlanilla(exportacion);
      expect(Buffer.from(xlsx).subarray(0, 4).toString("hex")).toBe("504b0304");
      await expect(transicionar(finanzas, periodoId, "DEVOLVER", "  ")).rejects.toMatchObject({ codigo: "LIQ-MOTIVO-REQUERIDO" });
      await transicionar(finanzas, periodoId, "DEVOLVER", "  Revisar importes  ");
      const [devuelta] = await registro.consultar(actor, periodoId);
      expect(devuelta).toMatchObject({ estado: "BORRADOR", motivoDevolucion: "Revisar importes" });
      const [falta] = await db.execute(sql`select id from public.faltas where empleado_id = ${empleado.id}`);
      if (!falta) throw new Error("No se encontró la falta de prueba.");
      await db.execute(sql`
        update public.tipos_falta set descuenta_sueldo = true
        where id = (select tipo_falta_id from public.faltas where id = ${falta.id})
      `);
      // Una falta sin justificar que descuenta un día en otro tramo del mismo período.
      // Se registra después del cambio del tipo y copia sus condiciones vigentes (RN-FAL-04).
      const [descontada] = await db.execute<{ id: string }>(sql`
        insert into public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
        select f.empleado_id, f.tipo_falta_id, '2050-04-11', '2050-04-11', t.descuenta_sueldo, t.exige_certificado
        from public.faltas f join public.tipos_falta t on t.id = f.tipo_falta_id
        where f.id = ${falta.id} returning id
      `);
      if (!descontada) throw new Error("No se creó la falta que descuenta.");
      await generar(actor, periodoId);
      const [conDescuento] = await registro.consultar(actor, periodoId);
      expect(conDescuento).toMatchObject({ neto: 2930, lineas: [{ faltas: 100, ajustes: 30 }] });
      await expect(app.begin(async (tx) => {
        await tx`select set_config('app.usuario_id', ${actor.id}, true)`;
        await tx`select private.borrar_falta_y_preparar_regeneracion(${descontada.id}::bigint)`;
      })).rejects.toThrow("LIQ-REGENERACION-PENDIENTE");
      const [sinBorradoParcial] = await db.execute(sql`select id from public.faltas where id = ${descontada.id}`);
      expect(sinBorradoParcial).toBeDefined();
      const jefe = unUsuario({ perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104", empresaId: Number(empresa.id), unidades: [Number(unidad.id)] });
      const faltas = new DrizzleRegistroFaltas(drizzle(app));
      const faltaId = idDe<"Falta">(Number(descontada.id));
      await expect(faltas.borrar(jefe, faltaId)).rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
      await expect(registro.regenerarPorFalta(jefe, periodoId, empleadoId)).rejects
        .toMatchObject({ codigo: "AUT-SIN-PERMISO" });
      await db.execute(sql`
        insert into public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
        select ${empresa.id}, ${jefe.id}, id, true, 'ACTIVA' from public.perfiles where codigo = 'JEFE_UNIDAD'
        on conflict (empresa_id, usuario_id) do nothing
      `);
      await db.execute(sql`
        insert into public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id) values (${empresa.id}, ${jefe.id}, ${unidad.id})
      `);
      await faltas.borrar(jefe, faltaId);
      const [sinDescuento] = await registro.consultar(actor, periodoId);
      expect(sinDescuento).toMatchObject({
        neto: 3030, netoRd: 1530, monotributo: 1500,
        lineas: [{ faltas: 0, ajustes: 30, rd: 50, detalles: [
          { descripcion: "Ajuste manual", importe: 50 },
          { descripcion: "Descuento manual", importe: 20 },
        ] }],
      });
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
        await tx`delete from public.empresas where id = ${empresa.id}`;
      });
    } finally {
      await Promise.all([conexion.end(), app.end()]);
    }
  }
});
