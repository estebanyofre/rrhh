import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { crearCrearConcepto, crearAsignarConcepto } from "@/application/liquidacion/GestionarConceptosM41";
import { crearGenerarPlanilla } from "@/application/liquidacion/GenerarPlanilla";
import { crearTransicionarPlanilla } from "@/application/liquidacion/TransicionarPlanilla";
import { crearConfirmarPagoPlanilla } from "@/application/liquidacion/ConfirmarPagoPlanilla";
import { crearConsultarMisRecibos } from "@/application/liquidacion/ConsultarMisRecibos";
import { DrizzleConceptos } from "@/infrastructure/persistence/drizzle/DrizzleConceptos";
import { DrizzleGeneracionPlanilla } from "@/infrastructure/persistence/drizzle/DrizzleGeneracionPlanilla";
import { DrizzleMisRecibos } from "@/infrastructure/persistence/drizzle/DrizzleMisRecibos";
import { idDe, type IdDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

const RRHH = "00000000-0000-4000-8000-000000000102";
const FINANZAS = "00000000-0000-4000-8000-000000000103";
const EMPLEADO = "00000000-0000-4000-8000-000000000105";
const rrhh = unUsuario({ perfil: "RRHH", id: RRHH });
const finanzas = unUsuario({ perfil: "FINANZAS", id: FINANZAS });

/** M4.1: alta bruto/neto, asignación, efecto en planilla, congelado y recibo. */
it("conceptos por etapa: bruto suma antes de aportes, neto después, pagada congela la regla", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const db = drizzle(app);
  const conceptos = new DrizzleConceptos(db);
  const generacion = new DrizzleGeneracionPlanilla(db);
  const dni = String(randomUUID()).slice(0, 8).replace(/\D/g, "").padStart(8, "3");
  const sufijo = randomUUID().slice(0, 6);
  let periodoId: IdDe<"PeriodoLiquidacion"> | null = null;

  try {
    // Restos de corridas previas: el usuario empleado se vincula a este legajo
    // y el período 2099-01 puede tener planillas pagadas de corridas pasadas
    // (la limpieza local hace los disparadores a un lado, como en TK-24).
    await owner`update public.empleados set usuario_id = null where usuario_id = ${EMPLEADO}::uuid`;
    await owner`set session_replication_role = replica`;
    try {
      await owner`delete from public.lineas_conceptos d
        using public.lineas_planilla l, public.planillas p, public.periodos_liquidacion pe
        where d.linea_planilla_id = l.id and l.planilla_id = p.id and p.periodo_id = pe.id
          and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.lineas_planilla l
        using public.planillas p, public.periodos_liquidacion pe
        where l.planilla_id = p.id and p.periodo_id = pe.id and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.planillas using public.periodos_liquidacion pe
        where planillas.periodo_id = pe.id and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.periodos_liquidacion where anio = 2099 and mes = 1`;
      // Las faltas salen en replica (trigger de período pagado en el DELETE)
      // y bloquean por RESTRICT el borrado de legajos de la fase normal.
      await owner`delete from public.faltas`;
    } finally {
      await owner`set session_replication_role = DEFAULT`;
    }
    // La generación es de toda la empresa: los legajos de rondas previas
    // bloquean el envío. Salen en modo normal, ya restaurado DEFAULT: con
    // session_replication_role = replica el DELETE no dispara la cascada
    // y deja asignaciones, horarios y horas huérfanas (TK-50). Antes van
    // los bloqueos RESTRICT sin trigger de borrado.
    await owner`delete from public.sanciones`;
    await owner`delete from public.solicitudes_vacaciones`;
    await owner`delete from public.empleados`;
    // Huérfanas de corridas con la limpieza vieja (en modo normal, borrar
    // el horario cascada a reglas, tramos y excepciones).
    await owner`delete from public.conceptos_asignaciones a
      where a.empleado_id is not null
        and not exists (select 1 from public.empleados e where e.id = a.empleado_id)`;
    await owner`delete from public.empleado_horarios h
      where not exists (select 1 from public.empleados e where e.id = h.empleado_id)`;
    await owner`delete from public.horas_adicionales h
      where not exists (select 1 from public.empleados e where e.id = h.empleado_id)`;
    // TK-50: tras la limpieza inicial no puede quedar ninguna huérfana.
    const [horariosHuerfanas] = await owner`
      select count(*)::int as cantidad from public.empleado_horarios h
      where not exists (select 1 from public.empleados e where e.id = h.empleado_id)`;
    expect(Number(horariosHuerfanas?.cantidad ?? -1)).toBe(0);
    const [horasHuerfanas] = await owner`
      select count(*)::int as cantidad from public.horas_adicionales h
      where not exists (select 1 from public.empleados e where e.id = h.empleado_id)`;
    expect(Number(horasHuerfanas?.cantidad ?? -1)).toBe(0);
    const [empresa] = await owner`select id from public.empresas order by id limit 1`;
    const [forma] = await owner`select id from public.formas_pago order by id limit 1`;
    if (!empresa || !forma) throw new Error("Faltan los datos locales");

    // Categoría mensual con precio vigente (10.000,00$) y un legajo propio.
    const [categoria] = await owner`
      insert into public.categorias (empresa_id, codigo, nombre, modalidad)
      values (${empresa.id}, ${"M41-" + sufijo}, 'Producción M41', 'MENSUAL') returning id`;
    if (!categoria) throw new Error("Faltan los datos de categoría");
    const [precio] = await owner`
      insert into public.categoria_precios (categoria_id, importe, vigente_desde)
      values (${categoria.id}, 10000.00, '2099-01-01') returning id`;
    if (!precio) throw new Error("Faltan los datos de precio");
    const [unidad] = await owner`
      insert into public.unidades_negocio (empresa_id, codigo, nombre)
      values (${empresa.id}, ${"M41U-" + sufijo}, 'Planta M41') returning id`;
    const [empleado] = await owner`
      insert into public.empleados (dni, cuit_cuil, cbu, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
      values (${dni}, ${"20" + dni.padStart(8, "0") + "0"}, '0000000000000000000000', 'Uno', 'Etapa',
        '2098-01-01', ${forma.id}, ${EMPLEADO}::uuid) returning id`;
    if (!unidad || !empleado) throw new Error("Faltan los datos del legajo");
    await owner`
      insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
      values (${empleado.id}, ${categoria.id}, '2098-01-01')`;
    await owner`
      insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
      values (${empleado.id}, ${unidad.id}, '2098-01-01')`;

    // UC-28 · RN-LIQ-33/34: alta de concepto bruto (10 % del bruto sin faltas)
    // y neto (descuento fijo), con orden de aplicación.
    await crearCrearConcepto({ crear: (actor, datos) => conceptos.crear(actor, datos) })(rrhh, {
      empresaId: idDe<"Empresa">(Number(empresa.id)),
      codigo: "PREMIO_" + sufijo.toUpperCase(), nombre: "Premio por producción",
      tipo: "BONIFICACION", alcance: "EMPLEADO", orden: 5,
      vigencia: { etapa: "BRUTO", base: "BRUTO_SIN_FALTAS", forma: "PORCENTAJE", tasa: 10000, montoCentavos: null, vigenteDesde: "2099-01-01" },
    });
    await crearCrearConcepto({ crear: (actor, datos) => conceptos.crear(actor, datos) })(rrhh, {
      empresaId: idDe<"Empresa">(Number(empresa.id)),
      codigo: "ADELANTO_" + sufijo.toUpperCase(), nombre: "Adelanto a recuperar",
      tipo: "DESCUENTO", alcance: "EMPLEADO", orden: 6,
      vigencia: { etapa: "NETO", base: "SALARIO_BASICO", forma: "FIJO", tasa: null, montoCentavos: 25_000, vigenteDesde: "2099-01-01" },
    });
    // RN-LIQ-33: el alta no aplica sola; RRHH asigna por empleado.
    for (const codigo of ["PREMIO_" + sufijo.toUpperCase(), "ADELANTO_" + sufijo.toUpperCase()]) {
      const [concepto] = await owner`select id from public.conceptos where codigo = ${codigo}`;
      if (!concepto) throw new Error("No se encontró el concepto creado");
      await crearAsignarConcepto({ asignar: (actor, datos) => conceptos.asignar(actor, datos) })(rrhh, {
        conceptoId: idDe<"Concepto">(Number(concepto.id)), empleadoId: Number(empleado.id),
        categoriaId: null, vigenteDesde: "2099-01-01", vigenteHasta: null,
      });
    }

    // Genera la planilla de prueba y verifica el efecto bruto/neto.
    await owner`
      insert into public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
      values (${empresa.id}, 2099, 1, '2099-01-01', '2099-01-31') on conflict do nothing`;
    const [periodo] = await owner`select id from public.periodos_liquidacion where anio = 2099 and mes = 1`;
    if (!periodo) throw new Error("Falta el período de prueba");
    periodoId = idDe<"PeriodoLiquidacion">(Number(periodo.id));
    const resumen = await crearGenerarPlanilla({ generar: (actor, periodo) => generacion.generar(actor, periodo) })(rrhh, periodoId);
    expect(resumen.bloqueadas).toBeGreaterThanOrEqual(0);

    const [linea] = await owner`
      select * from public.lineas_planilla
      where planilla_id = ${Number(resumen.planillaId)} and empleado_id = ${Number(empleado.id)}`;
    if (!linea) throw new Error("Falta la línea del empleado");
    // Básico 1.033.333 (prorrateo 31 días sobre base 30) + premio 10 % =
    // 103.333 → bruto 1.136.666; aportes 0; adelanto -25.000.
    expect(Number(linea.remuneracion_bruta) * 100).toBe(1_136_666);
    expect(Number(linea.neto_pagar) * 100).toBe(1_111_666);
    expect(Number(linea.costo_laboral) * 100).toBe(1_111_666);

    const [premio, adelanto] = await owner`
      select * from public.lineas_conceptos where linea_planilla_id = ${Number(linea.id)}
      order by orden`;
    if (!premio || !adelanto) throw new Error("Faltan los conceptos de la línea");
    expect(premio.tipo).toBe("BONIFICACION");
    expect(premio.etapa).toBe("BRUTO");
    expect(premio.regla_base).toBe("BRUTO_SIN_FALTAS");
    expect(premio.forma).toBe("PORCENTAJE");
    expect(Number(premio.importe) * 100).toBe(103_333);
    expect(Number(premio.base) * 100).toBe(1_033_333);
    expect(adelanto.tipo).toBe("DESCUENTO");
    expect(adelanto.etapa).toBe("NETO");
    expect(adelanto.forma).toBe("FIJO");
    expect(Number(adelanto.importe) * 100).toBe(25_000);

    // RN-LIQ-37: pagar congela; cambiar la tasa no toca la línea pagada.
    await crearTransicionarPlanilla({ transicionar: (actor, periodo, accion, motivo) =>
      generacion.transicionar(actor, periodo, accion, motivo) })(rrhh, periodoId, "ENVIAR");
    await crearConfirmarPagoPlanilla({ confirmarPago: (actor, periodo, fecha) =>
      generacion.confirmarPago(actor, periodo, fecha) })(finanzas, periodoId, "2099-02-10");
    const [premioConcepto] = await owner`
      select id from public.conceptos
      where codigo = ${"PREMIO_" + sufijo.toUpperCase()} and empresa_id = ${empresa.id}`;
    if (!premioConcepto) throw new Error("No se encontró el concepto de premio");
    await app.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${RRHH}, true)`;
      const [res] = await tx`select private.cargar_vigencia_concepto(${Number(premioConcepto.id)}::bigint,
        'BRUTO'::public.tipo_etapa_concepto, 'BRUTO_SIN_FALTAS'::public.tipo_base_concepto,
        'PORCENTAJE'::public.tipo_forma_concepto, 20.000, null::bigint, '2099-06-01'::date) as error`;
      expect(res?.error).toBeNull();
    });
    const [premioTrasCambio] = await owner`
      select * from public.lineas_conceptos
      where linea_planilla_id = ${Number(linea.id)} and orden = 5`;
    if (!premioTrasCambio) throw new Error("Falta el premio congelado");
    expect(Number(premioTrasCambio.importe) * 100).toBe(103_333); // congelado

    // La exportación de la planilla pagada muestra etapa y forma (RN-LIQ-37).
    const exportacion = await generacion.exportar(rrhh, periodoId);
    if (!exportacion) throw new Error("La exportación no devolvió la planilla pagada");
    const premioExportado = exportacion.planilla.lineas[0]?.detalles
      .find((d) => d.tipo === "BONIFICACION" && d.etapa === "BRUTO");
    expect(premioExportado?.forma).toBe("PORCENTAJE");
    expect(premioExportado?.reglaBase).toBe("BRUTO_SIN_FALTAS");

    // El recibo del empleado muestra el concepto bruto con su etapa.
    const empleadoActor = {
      ...unUsuario({ perfil: "EMPLEADO", id: EMPLEADO }),
      empleadoId: idDe<"Empleado">(Number(empleado.id)),
    };
    const recibos = await crearConsultarMisRecibos({
      consultar: (actor) => new DrizzleMisRecibos(db).consultar(actor),
    })(empleadoActor);
    expect(recibos.length).toBeGreaterThan(0);
    const premioRecibo = recibos[0]?.conceptos.find((c) => c.tipo === "BONIFICACION");
    expect(premioRecibo?.descripcion).toContain("Premio");
    expect(premioRecibo?.etapa).toBe("BRUTO");
  } finally {
    // Sin rastro: el usuario empleado queda libre y el período de prueba no
    // contamina a los otros tests de integración.
    try {
      await owner`set session_replication_role = replica`;
      await owner`update public.empleados set usuario_id = null where usuario_id = ${EMPLEADO}::uuid`;
      await owner`delete from public.lineas_conceptos d
        using public.lineas_planilla l, public.planillas p, public.periodos_liquidacion pe
        where d.linea_planilla_id = l.id and l.planilla_id = p.id and p.periodo_id = pe.id
          and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.lineas_planilla l
        using public.planillas p, public.periodos_liquidacion pe
        where l.planilla_id = p.id and p.periodo_id = pe.id and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.planillas using public.periodos_liquidacion pe
        where planillas.periodo_id = pe.id and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.periodos_liquidacion where anio = 2099 and mes = 1`;
      await owner`delete from public.conceptos where codigo like 'PREMIO_%' or codigo like 'ADELANTO_%'`;
    } catch { /* la limpieza no interrumpe el resultado */ } finally {
      await owner`set session_replication_role = DEFAULT`;
    }
    // El legajo sale en modo normal, con replica ya restaurada: en replica
    // el DELETE no cascada y deja sus asignaciones huérfanas (TK-50). Las
    // líneas de planilla ya salieron en el bloque anterior.
    try {
      await owner`delete from public.empleados where apellido = 'Etapa'`;
    } catch { /* la limpieza no interrumpe el resultado */ }
    await owner.end();
    await app.end();
  }
});
