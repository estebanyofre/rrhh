import { randomInt, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearConsultarResumenHoras, crearGuardarHoras } from "@/application/liquidacion/HorasTrabajadas";
import { DrizzleHorasTrabajadas } from "@/infrastructure/persistence/drizzle/DrizzleHorasTrabajadas";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

it("UC-29 v2: propuesta desde el horario, confirmación con motivo y período pagado congelado", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const dni = String(randomInt(10_000_000, 89_000_000));
  const codigo = `T24-${randomUUID().slice(0, 8)}`;
  // Artefactos de corridas anteriores del mismo período: la planilla pagada
  // que queda en la base congelaría la primera confirmación. Como una
  // planilla pagada es inmutable por diseño (ADR 0004), la limpieza local del
  // test hace los disparadores a un lado con session_replication_role.
  const limpiarPeriodo = async () => {
    await owner`set session_replication_role = replica`;
    try {
      await owner`delete from public.lineas_planilla l using public.planillas pl, public.periodos_liquidacion p
        where l.planilla_id = pl.id and pl.periodo_id = p.id and p.anio = 2099 and p.mes = 1`;
      await owner`delete from public.cargas_horarias c using public.periodos_liquidacion p
        where c.periodo_id = p.id and p.anio = 2099 and p.mes = 1`;
      await owner`delete from public.planillas where periodo_id in (
        select id from public.periodos_liquidacion where anio = 2099 and mes = 1)`;
      await owner`delete from public.periodos_liquidacion where anio = 2099 and mes = 1`;
    } finally {
      await owner`set session_replication_role = DEFAULT`;
    }
  };
  try {
    await limpiarPeriodo();


    const [empresa] = await owner`select id from public.empresas order by id limit 1`;
    const [forma] = await owner`select id from public.formas_pago order by id limit 1`;
    if (!forma || !empresa) throw new Error("Faltan los datos locales");
    const [categoria] = await owner`
      insert into public.categorias (empresa_id, codigo, nombre, modalidad)
      values (${empresa.id}, ${codigo}, 'Horaria M2.3', 'HORARIA') returning id`;
    if (!categoria) throw new Error("Falta la categoría de prueba");
    const [empleado] = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${dni}, 'Horario', 'M2.3', '2020-01-01', ${forma.id}) returning id`;
    if (!empleado) throw new Error("Falta el empleado de prueba");
    await owner`
      insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
      values (${empleado.id}, ${categoria.id}, '2020-01-01')`;
    const [unidad] = await owner`
      insert into public.unidades_negocio (empresa_id, codigo, nombre)
      values (${empresa.id}, ${codigo + '-U'}, 'Unidad M2.3') returning id`;
    if (!unidad) throw new Error("Falta la unidad de prueba");
    await owner`
      insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
      values (${empleado.id}, ${unidad.id}, '2020-01-01')`;
    // Recargos vigentes (UC-43) para la empresa de prueba.
    await app.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true)`;
      await tx`select private.guardar_recargo_horas(${empresa.id}::bigint, 'HABIL', 50000, '2020-01-01', NULL)`;
    });

    // Horario L-V 09:00–17:00 con pausa (420 min por día hábil), vigente todo enero 2099.
    await app.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true)`;
      const [res] = await tx`select private.guardar_horario_empleado(${empleado.id}::bigint,
        ${JSON.stringify({
          vigenteDesde: "2099-01-01", semanasCiclo: 1,
          reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
            diaSemana, semanaCiclo: 1,
            tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }],
          })),
          reglasMensuales: [], excepciones: [],
        })}::text::jsonb) as error`;
      if (res?.error) throw new Error(res.error);
    });

    const horas = new DrizzleHorasTrabajadas(drizzle(app));
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const empleadoId = idDe<"Empleado">(Number(empleado.id));

    // RN-LIQ-27/29: propuesta del período = días hábiles de enero 2099 × 7 h.
    const resumen = await crearConsultarResumenHoras(horas)(actor, 2099, 1);
    const mia = resumen.find((e) => e.empleadoId === empleadoId);
    expect(mia?.propuesta).not.toBeNull();
    expect(mia?.estado).toBe("PENDIENTE");
    let diasHabiles = 0;
    for (let d = 1; d <= 31; d++) {
      const dia = new Date(Date.UTC(2099, 0, d)).getUTCDay();
      if (dia >= 1 && dia <= 5) diasHabiles++;
    }
    expect(mia?.propuesta?.horasPagables).toBe(diasHabiles * 7);
    expect(mia?.propuesta?.esEstimacion).toBe(true);

    // RN-LIQ-30: confirmación con motivo y auditoría.
    await expect(crearGuardarHoras(horas)(actor, empleadoId, 2099, 1,
      mia!.propuesta!.horasPagables, "Confirmación del cálculo del período")).resolves.toBeUndefined();
    await expect(crearGuardarHoras(horas)(actor, empleadoId, 2099, 1, 150, "  "))
      .rejects.toMatchObject({ codigo: "LIQ-MOTIVO-REQUERIDO" });

    const confirmado = (await crearConsultarResumenHoras(horas)(actor, 2099, 1))
      .find((e) => e.empleadoId === empleadoId);
    expect(confirmado?.estado).toBe("CONFIRMADA");
    expect(confirmado?.desfasado).toBe(false);
    expect(confirmado?.guardado?.horas).toBe(diasHabiles * 7);

    // RN-LIQ-32: planilla pagada congela la carga. Las líneas solo se pueden
    // insertar en borrador (trigger proteger_lineas_planilla), así que la
    // planilla nace borrador y se paga después de cargar su línea.
    await owner.begin(async tx => {
      await tx`insert into public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
        values (${empresa.id}, 2099, 1, '2099-01-01', '2099-01-31') on conflict do nothing`;
      const [p] = await tx`select id from public.periodos_liquidacion where anio = 2099 and mes = 1`;
      if (!p) throw new Error("Falta el período de prueba");
      const [pl] = await tx`insert into public.planillas (periodo_id, estado, pagada_en)
        values (${p.id}, 'BORRADOR', null) returning id`;
      if (!pl) throw new Error("Falta la planilla de prueba");
      // La línea exige precio vigente de la categoría; en una base recién
      // reseteada no existe, así que se crea acá mismo.
      await tx`insert into public.categoria_precios (categoria_id, importe, vigente_desde)
        select ${categoria.id}, 500000.00, date_trunc('month', make_date(2099, 1, 1))::date
        where not exists (select 1 from public.categoria_precios where categoria_id = ${categoria.id})`;
      await tx`insert into public.lineas_planilla (planilla_id, empleado_id, legajo, nombre_completo,
        unidad_negocio_id, unidad_negocio_nombre, categoria_id, categoria_nombre, modalidad,
        categoria_precio_id, importe_unitario, forma_pago_id, porcentaje_rd, porcentaje_mt,
        dias_periodo, dias_con_actividad, estado)
        select ${pl.id}, ${empleado.id}, 'T24', 'M2.3', u.unidad_negocio_id, un.nombre,
          ${categoria.id}, 'H', 'HORARIA',
          (select id from public.categoria_precios where categoria_id = ${categoria.id} limit 1), 1, ${forma.id}, 100, 0, 30, 30, 'BLOQUEADA'
        from public.empleado_unidad_negocio u
        join public.unidades_negocio un on un.id = u.unidad_negocio_id
        where u.empleado_id = ${empleado.id} limit 1`;
      await tx`update public.planillas set estado = 'PAGADA', pagada_en = '2099-02-10' where id = ${pl.id}`;
    });
    await expect(crearGuardarHoras(horas)(actor, empleadoId, 2099, 1, 100, "Editar tras pago"))
      .rejects.toMatchObject({ codigo: "LIQ-PERIODO-PAGADO" });
    const congelado = (await crearConsultarResumenHoras(horas)(actor, 2099, 1))
      .find((e) => e.empleadoId === empleadoId);
    expect(congelado?.pagadaCongelada).toBe(true);
    expect(congelado?.guardado?.horas).toBe(diasHabiles * 7);
  } finally {
    await limpiarPeriodo();
    await owner`delete from public.empleados where dni = ${dni}`;
    await owner`delete from public.categorias where codigo = ${codigo}`;
    await owner.end();
    await app.end();
  }
});
