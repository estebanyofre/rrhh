import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { crearGenerarPlanilla } from "@/application/liquidacion/GenerarPlanilla";
import { crearEditarLineaPlanilla } from "@/application/liquidacion/EditarLineaPlanilla";
import { crearTransicionarPlanilla } from "@/application/liquidacion/TransicionarPlanilla";
import { crearConfirmarPagoPlanilla } from "@/application/liquidacion/ConfirmarPagoPlanilla";
import { crearExcelPlanilla } from "@/infrastructure/exportacion/ExcelPlanilla";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleGeneracionPlanilla } from "@/infrastructure/persistence/drizzle/DrizzleGeneracionPlanilla";
import { DrizzleMisRecibos } from "@/infrastructure/persistence/drizzle/DrizzleMisRecibos";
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
      const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102", empresaId: Number(empresa.id) });
      await db.execute(sql`
        insert into public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
        select ${empresa.id}, ${actor.id}, id, true, 'ACTIVA' from public.perfiles where codigo = 'RRHH'
      `);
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
      // TK-75 · RN-MIX-02: la forma mixta solo se genera con validación vigente.
      await db.execute(sql`
        insert into public.validaciones_servicio_independiente (empleado_id, vigente_desde, fuente, registrado_por)
        values (${empleado.id}, '2050-01-01', 'Dictamen estudio prueba', ${actor.id})
      `);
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
        await tx`select set_config('app.empresa_id', ${String(empresa.id)}, true)`;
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
        await tx`delete from public.rectificativas_conciliacion where resultado_id in
          (select id from public.resultados_importados where importacion_id in
            (select id from public.importaciones_estudio where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})))`;
        await tx`delete from public.resultados_importados where importacion_id in
          (select id from public.importaciones_estudio where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id}))`;
        await tx`delete from public.importaciones_estudio where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})`;
        await tx`delete from public.exportaciones_estudio where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})`;
        await tx`delete from public.periodos_liquidacion where empresa_id = ${empresa.id}`;
        await tx`delete from public.faltas where empleado_id in (select id from public.empleados where dni = ${dni})`;
        await tx`delete from public.certificados_entregados where empleado_id in (select id from public.empleados where dni = ${dni})`;
        await tx`delete from public.vinculos_empleado where empleado_id in (select id from public.empleados where dni = ${dni})`;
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

it("TK-67 · UC-30 · RN-LIQ-26: las horas extra entran al bruto y el detalle faltante bloquea la línea", async () => {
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
  const dni2 = String(randomInt(10_000_000, 89_000_000));
  const dni3 = String(randomInt(10_000_000, 89_000_000));
  const dni4 = String(randomInt(10_000_000, 89_000_000));
  const nombreEmpresa = `Prueba TK-67 HE ${dni}`;
  try {
    const datos = await db.transaction(async (tx) => {
      const [empresa] = await tx.execute(sql`
        insert into public.empresas (nombre, base_dias_mes) values (${nombreEmpresa}, 31) returning id
      `);
      if (!empresa) throw new Error("No se creó la empresa HE67.");
      const [unidad] = await tx.execute(sql`
        insert into public.unidades_negocio (empresa_id, codigo, nombre)
        values (${empresa.id}, 'HE67', 'Unidad HE67') returning id
      `);
      if (!unidad) throw new Error("No se creó la unidad HE67.");
      const [categoria] = await tx.execute(sql`
        insert into public.categorias (empresa_id, codigo, nombre, modalidad)
        values (${empresa.id}, 'HE67', 'Mensual HE67', 'MENSUAL') returning id
      `);
      if (!categoria) throw new Error("No se creó la categoría HE67.");
      await tx.execute(sql`
        insert into public.categoria_precios (categoria_id, importe, vigente_desde)
        values (${categoria.id}, 192000, '2050-05-01')
      `);
      // Criterio diario de 8 h con divisor propio de 200 (212000).
      await tx.execute(sql`
        insert into public.categoria_horas_extra (categoria_id, alcance, umbral_minutos, divisor_horas, vigente_desde)
        values (${categoria.id}, 'DIARIO', 480, 200, '2050-05-01')
      `);
      const [categoriaHoraria] = await tx.execute(sql`
        insert into public.categorias (empresa_id, codigo, nombre, modalidad)
        values (${empresa.id}, 'HE67H', 'Horaria HE67', 'HORARIA') returning id
      `);
      if (!categoriaHoraria) throw new Error("No se creó la categoría horaria HE67.");
      await tx.execute(sql`
        insert into public.categoria_precios (categoria_id, importe, vigente_desde)
        values (${categoriaHoraria.id}, 5000, '2050-05-01')
      `);
      await tx.execute(sql`
        insert into public.categoria_horas_extra (categoria_id, alcance, umbral_minutos, divisor_horas, vigente_desde)
        values (${categoriaHoraria.id}, 'DIARIO', 480, NULL, '2050-05-01')
      `);
      const crearEmpleado = async (dniEmpleado: string, apellido: string, categoriaId: number = Number(categoria.id)) => {
        const [empleado] = await tx.execute(sql`
          insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, cuit_cuil, alias_bancario)
          select ${dniEmpleado}, 'Prueba', ${apellido}, '2050-05-01', f.id, ${`20${dniEmpleado}2`}, 'prueba.he67'
          from public.formas_pago f where empresa_id = ${empresa.id} and porcentaje_rd = 100 returning id
        `);
        if (!empleado) throw new Error("No se creó el empleado HE67.");
        await tx.execute(sql`
          insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
          values (${empleado.id}, ${unidad.id}, '2050-05-01')
        `);
        await tx.execute(sql`
          insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
          values (${empleado.id}, ${categoriaId}, '2050-05-01')
        `);
        const [horario] = await tx.execute(sql`
          insert into public.empleado_horarios (empleado_id, vigente_desde, semanas_ciclo)
          values (${empleado.id}, '2050-05-01', 1) returning id
        `);
        if (!horario) throw new Error("No se creó el horario HE67.");
        for (const diaSemana of [1, 2, 3, 4, 5]) {
          const [regla] = await tx.execute(sql`
            insert into public.empleado_horario_reglas (horario_id, tipo, dia_semana, semana_ciclo)
            values (${horario.id}, 'SEMANAL', ${diaSemana}, 1) returning id
          `);
          if (!regla) throw new Error("No se creó la regla HE67.");
          await tx.execute(sql`
            insert into public.empleado_horario_tramos (regla_id, minuto_desde, minuto_hasta)
            values (${regla.id}, 540, 1020)
          `);
        }
        return empleado;
      };
      const conTramo = await crearEmpleado(dni, "HE67");
      const sinDetalle = await crearEmpleado(dni2, "HE67B");
      // Lunes 2050-05-02: jornada de 8 h + 2 h con tramo exceden el límite diario.
      await tx.execute(sql`
        insert into public.horas_adicionales (empleado_id, fecha, modo, tramo_desde, tramo_hasta, motivo)
        values (${conTramo.id}, '2050-05-02', 'TRAMO', 1020, 1140, 'Tarea extendida')
      `);
      // El segundo trae minutos sin tramo: el criterio diario pide el detalle.
      await tx.execute(sql`
        insert into public.horas_adicionales (empleado_id, fecha, modo, minutos, motivo)
        values (${sinDetalle.id}, '2050-05-02', 'MINUTOS', 60, 'Minutos sin horario')
      `);
      // Horarios (misma jornada lun a vie): uno con la carga consistente con
      // el detalle (22 días × 8 h + 2 h = 178 h) y otro corregido a 100 h,
      // por debajo de los 178 h efectivos.
      const horariaConsistente = await crearEmpleado(dni3, "HE67C", Number(categoriaHoraria.id));
      const horariaCorregida = await crearEmpleado(dni4, "HE67D", Number(categoriaHoraria.id));
      for (const empleadoHorario of [horariaConsistente, horariaCorregida]) {
        await tx.execute(sql`
          insert into public.horas_adicionales (empleado_id, fecha, modo, tramo_desde, tramo_hasta, motivo)
          values (${empleadoHorario.id}, '2050-05-02', 'TRAMO', 1020, 1140, 'Tarea extendida')
        `);
      }
      const [periodo] = await tx.execute(sql`
        insert into public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
        values (${empresa.id}, 2050, 5, '2050-05-01', '2050-05-31') returning id
      `);
      if (!periodo) throw new Error("No se creó el período HE67.");
      await tx.execute(sql`
        insert into public.cargas_horarias (empleado_id, periodo_id, horas, origen)
        values (${horariaConsistente.id}, ${periodo.id}, 178, 'HORARIO'),
               (${horariaCorregida.id}, ${periodo.id}, 100, 'HORARIO')
      `);
      return { empresa, categoria, periodo, conTramo, sinDetalle, horariaConsistente, horariaCorregida };
    });
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const registro = new DrizzleGeneracionPlanilla(drizzle(app));
    const generar = crearGenerarPlanilla(registro);
    const periodoId = idDe<"PeriodoLiquidacion">(Number(datos.periodo.id));

    const resumen = await generar(actor, periodoId);
    const [vista] = await registro.consultar(actor, periodoId);
    if (!vista) throw new Error("No se obtuvo la vista HE67.");
    expect(resumen.bloqueadas).toBe(2);
    // Valor hora: $192.000 ÷ 200 = $960. Extra: 2 h × $960 × 1,50 = $2.880.
    // Bruto: $192.000 del mes completo + $2.880 de horas extra.
    const lineaConExtra = vista.lineas.find((linea) => linea.empleadoId === Number(datos.conTramo.id));
    expect(lineaConExtra).toMatchObject({ bruta: 194880, estado: "OK" });
    expect(lineaConExtra!.detalles).toContainEqual(
      expect.objectContaining({ descripcion: "Horas extra hábiles (2 h al 50 % · valor hora $ 960,00)", importe: 2880 }),
    );
    expect(lineaConExtra!.detalles.filter((d) => d.descripcion.startsWith("Horas extra"))).toHaveLength(1);
    const lineaBloqueada = vista.lineas.find((linea) => linea.empleadoId === Number(datos.sinDetalle.id));
    expect(lineaBloqueada).toMatchObject({ estado: "BLOQUEADA" });
    expect(lineaBloqueada!.alertas).toContain("HORAS_EXTRA_SIN_DETALLE");
    // Horaria consistente: bruto = 178 h × $5.000 + solo el recargo del 50 %
    // de las 2 h extra ($5.000); la base de esas horas ya está en las 178 h.
    const lineaHoraria = vista.lineas.find((linea) => linea.empleadoId === Number(datos.horariaConsistente.id));
    expect(lineaHoraria).toMatchObject({ bruta: 895000, estado: "OK" });
    expect(lineaHoraria!.detalles).toContainEqual(
      expect.objectContaining({ descripcion: "Recargo por horas extra hábiles (2 h al 50 % · valor hora $ 5.000,00)", importe: 5000 }),
    );
    expect(lineaHoraria!.detalles.filter((d) => d.descripcion.includes("horas extra"))).toHaveLength(1);
    // Horaria corregida a 100 h contra 178 h efectivos: no se convalida el
    // recargo y la línea queda bloqueada, sin detalle de horas extra.
    const lineaCorregida = vista.lineas.find((linea) => linea.empleadoId === Number(datos.horariaCorregida.id));
    expect(lineaCorregida).toMatchObject({ bruta: 500000, estado: "BLOQUEADA" });
    expect(lineaCorregida!.alertas).toContain("HORAS_EXTRA_SIN_DETALLE");
    expect(lineaCorregida!.detalles.filter((d) => d.descripcion.includes("horas extra"))).toHaveLength(0);

    // Regenerar no duplica el extra: el detalle de etapa no es un ajuste manual.
    await generar(actor, periodoId);
    const [vistaRegenerada] = await registro.consultar(actor, periodoId);
    if (!vistaRegenerada) throw new Error("No se obtuvo la vista regenerada HE67.");
    const lineaRegenerada = vistaRegenerada.lineas.find((linea) => linea.empleadoId === Number(datos.conTramo.id));
    expect(lineaRegenerada).toMatchObject({ bruta: 194880 });
    expect(lineaRegenerada!.detalles.filter((d) => d.descripcion.startsWith("Horas extra"))).toHaveLength(1);

    // Se corrigen las dos líneas bloqueadas, se envía a Finanzas y se paga
    // para verificar el Excel exportado y el recibo con el desglose y el
    // valor hora congelados en la línea.
    await db.execute(sql`
      delete from public.horas_adicionales where empleado_id = ${datos.sinDetalle.id} and modo = 'MINUTOS'
    `);
    await db.execute(sql`
      insert into public.horas_adicionales (empleado_id, fecha, modo, tramo_desde, tramo_hasta, motivo)
      values (${datos.sinDetalle.id}, '2050-05-02', 'TRAMO', 1020, 1140, 'Tarea extendida')
    `);
    await db.execute(sql`
      update public.cargas_horarias set horas = 178 where empleado_id = ${datos.horariaCorregida.id}
    `);
    const resumenFinal = await generar(actor, periodoId);
    expect(resumenFinal.bloqueadas).toBe(0);
    const [vistaFinal] = await registro.consultar(actor, periodoId);
    if (!vistaFinal) throw new Error("No se obtuvo la vista final HE67.");
    await crearTransicionarPlanilla(registro)(actor, periodoId, "ENVIAR");
    const finanzas = unUsuario({ perfil: "FINANZAS", id: "00000000-0000-4000-8000-000000000103" });
    const exportacion = await registro.exportar(finanzas, periodoId);
    expect(exportacion).toMatchObject({ planilla: { estado: "ENVIADA_A_FINANZAS" }, pagos: expect.any(Array) });
    if (!exportacion) throw new Error("No se obtuvo la exportación HE67.");
    const xlsx = await crearExcelPlanilla(exportacion);
    expect(Buffer.from(xlsx).subarray(0, 4).toString("hex")).toBe("504b0304");
    const textoLibro = Object.values(unzipSync(new Uint8Array(xlsx))).map((contenido) => strFromU8(contenido)).join("\n");
    // La hoja nueva convive con las previas (export previo preservado) y
    // cada fila lleva el valor hora base en su descripción.
    expect(textoLibro).toContain('name="Totales"');
    expect(textoLibro).toContain('name="Lista de pago"');
    expect(textoLibro).toContain('name="Horas extra"');
    expect(textoLibro).toContain("Horas extra hábiles (2 h al 50 % · valor hora $ 960,00)");
    expect(textoLibro).toContain("Recargo por horas extra hábiles (2 h al 50 % · valor hora $ 5.000,00)");

    await crearConfirmarPagoPlanilla(registro)(finanzas, periodoId, "2050-06-05");
    await db.execute(sql`
      update public.empleados
      set usuario_id = '00000000-0000-4000-8000-000000000105'
      where id = ${datos.conTramo.id}
    `);
    // El legajo de la empresa de prueba solo es visible con la membresía
    // activa de esa misma empresa (RLS de recibos).
    await db.execute(sql`
      insert into public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
      select ${datos.empresa.id}, u.id, p.id, true, 'ACTIVA'
      from public.usuarios u
      join public.perfiles p on p.codigo = 'EMPLEADO'
      where u.id = '00000000-0000-4000-8000-000000000105'
      on conflict (empresa_id, usuario_id) do update
        set perfil_id = excluded.perfil_id, activo = true, estado = 'ACTIVA'
    `);
    const lineaPagada = vistaFinal.lineas.find((linea) => linea.empleadoId === Number(datos.conTramo.id));
    if (!lineaPagada) throw new Error("No se encontró la línea pagada HE67.");
    const reciboActor = unUsuario({
      perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105", empresaId: Number(datos.empresa.id),
    });
    const recibo = await new DrizzleMisRecibos(drizzle(app)).obtener(reciboActor, lineaPagada.id);
    expect(recibo).toMatchObject({ bruta: 194880 });
    expect(recibo!.conceptos).toContainEqual(
      expect.objectContaining({ descripcion: "Horas extra hábiles (2 h al 50 % · valor hora $ 960,00)", importe: 2880 }),
    );
  } finally {
    try {
      await conexion.begin(async (tx) => {
        const [empresa] = await tx`select id from public.empresas where nombre = ${nombreEmpresa}`;
        if (!empresa) return;
        // Una planilla pagada es inmutable incluso para el dueño (RN-LIQ-25):
        // el cleanup la devuelve a borrador para poder borrarla.
        await tx`alter table public.planillas disable trigger proteger_planilla_pagada`;
        await tx`
          update public.planillas set estado = 'BORRADOR', pagada_en = null
          where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})
        `;
        await tx`alter table public.planillas enable trigger proteger_planilla_pagada`;
        await tx`delete from public.planillas where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})`;
        await tx`delete from public.rectificativas_conciliacion where resultado_id in
          (select id from public.resultados_importados where importacion_id in
            (select id from public.importaciones_estudio where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})))`;
        await tx`delete from public.resultados_importados where importacion_id in
          (select id from public.importaciones_estudio where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id}))`;
        await tx`delete from public.importaciones_estudio where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})`;
        await tx`delete from public.exportaciones_estudio where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})`;
        await tx`delete from public.cargas_horarias where empleado_id in (select id from public.empleados where dni in (${dni}, ${dni2}, ${dni3}, ${dni4}))`;
        await tx`delete from public.pagos_servicio_independiente where empresa_id = ${empresa.id}`;
        await tx`delete from public.certificados_entregados where empleado_id in (select id from public.empleados where dni in (${dni}, ${dni2}, ${dni3}, ${dni4}))`;
        await tx`delete from public.vinculos_empleado where empleado_id in (select id from public.empleados where dni in (${dni}, ${dni2}, ${dni3}, ${dni4}))`;
        await tx`delete from public.validaciones_servicio_independiente where empleado_id in (select id from public.empleados where dni in (${dni}, ${dni2}, ${dni3}, ${dni4}))`;
        await tx`delete from public.solicitudes_licencia where empleado_id in (select id from public.empleados where dni in (${dni}, ${dni2}, ${dni3}, ${dni4}))`;
        await tx`delete from public.periodos_liquidacion where empresa_id = ${empresa.id}`;
        await tx`delete from public.empleados where dni in (${dni}, ${dni2}, ${dni3}, ${dni4})`;
        await tx`delete from public.empresa_usuarios where empresa_id = ${empresa.id}`;
        await tx`delete from public.categorias where empresa_id = ${empresa.id}`;
        await tx`delete from public.unidades_negocio where empresa_id = ${empresa.id}`;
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

it("TK-103 · UC-30 · RN-LIQ-51 a 55: el pago de días especiales entra al bruto por caso y no duplica al recalcular", async () => {
  const url = process.env.DATABASE_URL_TEST;
  const urlApp = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (valor: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname);
  if (!url || !urlApp || !esLocal(url) || !esLocal(urlApp) || new URL(urlApp).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local.");
  }
  const conexion = postgres(url, { max: 1 });
  const app = postgres(urlApp, { max: 1, prepare: false });
  const db = drizzle(conexion);
  const sufijo = String(randomInt(10_000_000, 89_000_000));
  const dniA = sufijo;
  const dniB = String(Number(sufijo) + 1);
  const dniC = String(Number(sufijo) + 2);
  const nombreEmpresa = `Prueba TK-103 ${sufijo}`;
  try {
    const datos = await db.transaction(async (tx) => {
      const [empresa] = await tx.execute(sql`
        insert into public.empresas (nombre, base_dias_mes) values (${nombreEmpresa}, 31) returning id
      `);
      if (!empresa) throw new Error("No se creó la empresa TK-103.");
      const [unidad] = await tx.execute(sql`
        insert into public.unidades_negocio (empresa_id, codigo, nombre)
        values (${empresa.id}, 'TK103', 'Unidad TK-103') returning id
      `);
      if (!unidad) throw new Error("No se creó la unidad TK-103.");
      const crearCategoria = async (codigo: string, modalidad: string, importe: number) => {
        const [categoria] = await tx.execute(sql`
          insert into public.categorias (empresa_id, codigo, nombre, modalidad)
          values (${empresa.id}, ${codigo}, ${codigo}, ${modalidad}) returning id
        `);
        if (!categoria) throw new Error("No se creó la categoría TK-103.");
        await tx.execute(sql`
          insert into public.categoria_precios (categoria_id, importe, vigente_desde)
          values (${categoria.id}, ${importe}, '2050-05-01')
        `);
        return categoria;
      };
      // A: mensual con divisor propio (200) para derivar el valor hora.
      const categoriaA = await crearCategoria("TK103A", "MENSUAL", 192000);
      await tx.execute(sql`
        insert into public.categoria_horas_extra (categoria_id, alcance, umbral_minutos, divisor_horas, vigente_desde)
        values (${categoriaA.id}, 'DIARIO', 480, 200, '2050-05-01')
      `);
      // B: mensual sin divisor configurado.
      const categoriaB = await crearCategoria("TK103B", "MENSUAL", 192000);
      // C: horaria a $5.000 la hora.
      const categoriaC = await crearCategoria("TK103C", "HORARIA", 5000);

      const crearEmpleado = async (dni: string, apellido: string, categoriaId: number) => {
        const [empleado] = await tx.execute(sql`
          insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, cuit_cuil, alias_bancario)
          select ${dni}, 'Prueba', ${apellido}, '2050-05-01', f.id, ${`20${dni}2`}, 'prueba.tk103'
          from public.formas_pago f where empresa_id = ${empresa.id} and porcentaje_rd = 100 returning id
        `);
        if (!empleado) throw new Error("No se creó el empleado TK-103.");
        await tx.execute(sql`
          insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
          values (${empleado.id}, ${unidad.id}, '2050-05-01')
        `);
        await tx.execute(sql`
          insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
          values (${empleado.id}, ${categoriaId}, '2050-05-01')
        `);
        const [horario] = await tx.execute(sql`
          insert into public.empleado_horarios (empleado_id, vigente_desde, semanas_ciclo)
          values (${empleado.id}, '2050-05-01', 1) returning id
        `);
        if (!horario) throw new Error("No se creó el horario TK-103.");
        for (const diaSemana of [1, 2, 3, 4, 5, 6, 7]) {
          const [regla] = await tx.execute(sql`
            insert into public.empleado_horario_reglas (horario_id, tipo, dia_semana, semana_ciclo)
            values (${horario.id}, 'SEMANAL', ${diaSemana}, 1) returning id
          `);
          if (!regla) throw new Error("No se creó la regla TK-103.");
          await tx.execute(sql`
            insert into public.empleado_horario_tramos (regla_id, minuto_desde, minuto_hasta)
            values (${regla.id}, 540, 1020)
          `);
        }
        return { empleado, horario };
      };
      const a = await crearEmpleado(dniA, "TK103A", Number(categoriaA.id));
      const b = await crearEmpleado(dniB, "TK103B", Number(categoriaB.id));
      const c = await crearEmpleado(dniC, "TK103C", Number(categoriaC.id));
      // El feriado 2050-05-06 figura como excepción sin jornada en los horarios de A y C.
      for (const horario of [a.horario, c.horario]) {
        await tx.execute(sql`
          insert into public.empleado_horario_excepciones (horario_id, fecha, sin_jornada)
          values (${horario.id}, '2050-05-06', true)
        `);
      }
      // Calendario: feriado nacional el 06 y día no laborable pago el 07.
      const [feriado] = await tx.execute(sql`
        insert into public.calendario_empresa (empresa_id, fecha, nombre, tipo)
        values (${empresa.id}, '2050-05-06', 'Feriado TK-103', 'FERIADO_NACIONAL') returning id
      `);
      if (!feriado) throw new Error("No se creó el feriado TK-103.");
      await tx.execute(sql`
        insert into public.calendario_empresa (empresa_id, fecha, nombre, tipo, paga_si_no_trabaja)
        values (${empresa.id}, '2050-05-07', 'Puente TK-103', 'DIA_NO_LABORABLE', true)
      `);
      // A y B trabajaron el feriado: tramos confirmados 09:00–17:00.
      for (const empleado of [a.empleado, b.empleado]) {
        const [confirmacion] = await tx.execute(sql`
          insert into public.feriado_confirmaciones (empleado_id, calendario_id, motivo, confirmado_por)
          values (${empleado.id}, ${feriado.id}, 'Trabajó el feriado', '00000000-0000-4000-8000-000000000102')
          returning id
        `);
        if (!confirmacion) throw new Error("No se creó la confirmación TK-103.");
        await tx.execute(sql`
          insert into public.feriado_confirmacion_tramos (confirmacion_id, desde, hasta)
          values (${confirmacion.id}, 540, 1020)
        `);
      }
      // Un adicional con tramo sobre el feriado confirmado de A: no debe cobrar
      // recargo de horas extra (RN-LIQ-54), solo el adicional del feriado.
      await tx.execute(sql`
        insert into public.horas_adicionales (empleado_id, fecha, modo, tramo_desde, tramo_hasta, motivo)
        values (${a.empleado.id}, '2050-05-06', 'TRAMO', 540, 1200, 'Adicional del feriado')
      `);
      const [periodo] = await tx.execute(sql`
        insert into public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
        values (${empresa.id}, 2050, 5, '2050-05-01', '2050-05-31') returning id
      `);
      if (!periodo) throw new Error("No se creó el período TK-103.");
      // Carga = propuesta UC-29 corregida (TK-103 ronda 2): 31 días × 8 h menos
      // el feriado (06) y el puente (07) del calendario, que van por rubro aparte.
      await tx.execute(sql`
        insert into public.cargas_horarias (empleado_id, periodo_id, horas, origen)
        values (${c.empleado.id}, ${periodo.id}, 232, 'HORARIO')
      `);
      return { empresa, periodo, a: a.empleado, b: b.empleado, c: c.empleado };
    });
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const registro = new DrizzleGeneracionPlanilla(drizzle(app));
    const generar = crearGenerarPlanilla(registro);
    const periodoId = idDe<"PeriodoLiquidacion">(Number(datos.periodo.id));

    const resumen = await generar(actor, periodoId);
    expect(resumen.bloqueadas).toBe(0);
    const [vista] = await registro.consultar(actor, periodoId);
    if (!vista) throw new Error("No se obtuvo la vista TK-103.");
    // A (mensual, divisor 200): básico $192.000 + adicional 8 h × $960 al 100 %.
    const lineaA = vista.lineas.find((linea) => linea.empleadoId === Number(datos.a.id));
    expect(lineaA).toMatchObject({ bruta: 199680, estado: "OK" });
    expect(lineaA!.detalles).toContainEqual(
      expect.objectContaining({ descripcion: "Adicional por feriado trabajado (8 h al 100 % · valor hora $ 960,00)", importe: 7680 }),
    );
    expect(lineaA!.detalles.filter((d) => d.descripcion.includes("horas extra"))).toHaveLength(0);
    // B (mensual sin divisor): el adicional no se calcula y queda la advertencia.
    const lineaB = vista.lineas.find((linea) => linea.empleadoId === Number(datos.b.id));
    expect(lineaB).toMatchObject({ bruta: 192000, estado: "ADVERTENCIA" });
    expect(lineaB!.alertas).toContain("FER-PAGO-SIN-DIVISOR");
    expect(lineaB!.detalles.filter((d) => d.descripcion.includes("feriado"))).toHaveLength(0);
    // C (horaria): carga de la propuesta (232 h × $5.000) + feriado no trabajado
    // 8 h + puente pago 8 h al 100 %. Sin la corrección de propuesta, las 16 h
    // de esos días estarían también en la carga y se cobrarían dos veces.
    const lineaC = vista.lineas.find((linea) => linea.empleadoId === Number(datos.c.id));
    expect(lineaC).toMatchObject({ bruta: 1240000, estado: "OK" });
    expect(lineaC!.detalles).toContainEqual(
      expect.objectContaining({ descripcion: "Feriado nacional no trabajado (8 h al 100 % · valor hora $ 5.000,00)", importe: 40000 }),
    );
    expect(lineaC!.detalles).toContainEqual(
      expect.objectContaining({ descripcion: "Día no laborable pago no trabajado (8 h al 100 % · valor hora $ 5.000,00)", importe: 40000 }),
    );

    // Recalcular no duplica ninguno de los rubros.
    await generar(actor, periodoId);
    const [vistaRegenerada] = await registro.consultar(actor, periodoId);
    if (!vistaRegenerada) throw new Error("No se obtuvo la vista regenerada TK-103.");
    const lineaARegen = vistaRegenerada.lineas.find((linea) => linea.empleadoId === Number(datos.a.id));
    expect(lineaARegen).toMatchObject({ bruta: 199680 });
    expect(lineaARegen!.detalles.filter((d) => d.descripcion.startsWith("Adicional por feriado"))).toHaveLength(1);
    const lineaCRegen = vistaRegenerada.lineas.find((linea) => linea.empleadoId === Number(datos.c.id));
    expect(lineaCRegen).toMatchObject({ bruta: 1240000 });
  } finally {
    try {
      await conexion.begin(async (tx) => {
        const [empresa] = await tx`select id from public.empresas where nombre = ${nombreEmpresa}`;
        if (!empresa) return;
        await tx`delete from public.planillas where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})`;
        await tx`delete from public.cargas_horarias where empleado_id in (select id from public.empleados where dni in (${dniA}, ${dniB}, ${dniC}))`;
        await tx`delete from public.periodos_liquidacion where empresa_id = ${empresa.id}`;
        await tx`delete from public.empleados where dni in (${dniA}, ${dniB}, ${dniC})`;
        await tx`delete from public.empresa_usuarios where empresa_id = ${empresa.id}`;
        await tx`delete from public.categorias where empresa_id = ${empresa.id}`;
        await tx`delete from public.unidades_negocio where empresa_id = ${empresa.id}`;
        await tx`delete from public.tipos_falta where empresa_id = ${empresa.id}`;
        await tx`delete from public.niveles_sancion where empresa_id = ${empresa.id}`;
        await tx`delete from public.formas_pago where empresa_id = ${empresa.id}`;
        await tx`delete from public.conceptos where empresa_id = ${empresa.id}`;
        await tx`delete from public.escalas_antiguedad where empresa_id = ${empresa.id}`;
        await tx`delete from public.tipos_licencia where empresa_id = ${empresa.id}`;
        await tx`delete from public.empresas where id = ${empresa.id}`;
      });
    } finally {
      await Promise.all([conexion.end(), app.end()]);
    }
  }
});
