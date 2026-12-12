import { randomInt, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import {
  crearConfigurarPresentismo, crearDecidirPresentismo,
} from "@/application/liquidacion/GestionarPresentismo";
import { crearGenerarPlanilla } from "@/application/liquidacion/GenerarPlanilla";
import { crearTransicionarPlanilla } from "@/application/liquidacion/TransicionarPlanilla";
import { crearConfirmarPagoPlanilla } from "@/application/liquidacion/ConfirmarPagoPlanilla";
import { crearConsultarMisRecibos } from "@/application/liquidacion/ConsultarMisRecibos";
import { DrizzlePresentismo } from "@/infrastructure/persistence/drizzle/DrizzlePresentismo";
import { DrizzleGeneracionPlanilla } from "@/infrastructure/persistence/drizzle/DrizzleGeneracionPlanilla";
import { DrizzleMisRecibos } from "@/infrastructure/persistence/drizzle/DrizzleMisRecibos";
import { idDe, type IdDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

const RRHH = "00000000-0000-4000-8000-000000000102";
const FINANZAS = "00000000-0000-4000-8000-000000000103";
const EMPLEADO = "00000000-0000-4000-8000-000000000105";
const rrhh = unUsuario({ perfil: "RRHH", id: RRHH });
const finanzas = unUsuario({ perfil: "FINANZAS", id: FINANZAS });

const horarioLv = JSON.stringify({
  vigenteDesde: "2026-01-01", semanasCiclo: 1,
  reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
    diaSemana, semanaCiclo: 1,
    tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }],
  })),
  reglasMensuales: [], excepciones: [],
});

/**
 * M4.2 · UC-45/46: configuración por categoría, propuesta en borrador sin
 * sumar sola, bloqueo del envío, aplicar/descartar/revertir auditado,
 * recálculo que conserva la decisión salvo cambio relevante (RN-LIQ-41),
 * devolución a borrador, pago, exportación y recibo.
 * Enero 2099 tiene 22 días hábiles L-V (01/01 jueves): el prorrateo usa las
 * jornadas programadas del horario, no los días corridos.
 */
it("presentismo: decide RRHH en borrador, la pendiente bloquea y el aplicado entra al bruto", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const db = drizzle(app);
  const presentismo = new DrizzlePresentismo(db);
  const generacion = new DrizzleGeneracionPlanilla(db);
  const sufijo = randomUUID().slice(0, 6);
  const dniBase = randomInt(30_000_000, 69_999_998);
  const dniDe = (n: number) => String(dniBase + n);
  let periodoId: IdDe<"PeriodoLiquidacion"> | null = null;
  let categoriaId = 0;
  let unidadId = 0;
  let tipoFaltaId = 0;
  const ids: number[] = [];

  try {
    await owner`update public.empleados set usuario_id = null where usuario_id = ${EMPLEADO}::uuid`;
    await owner`set session_replication_role = replica`;
    try {
      await owner`delete from public.presentismo_propuestas pp
        using public.planillas p, public.periodos_liquidacion pe
        where pp.planilla_id = p.id and p.periodo_id = pe.id and pe.anio = 2099 and pe.mes = 1`;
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
      await owner`delete from public.faltas`;
      await owner`delete from public.presentismos`;
    } finally {
      await owner`set session_replication_role = DEFAULT`;
    }
    // El barrido de legajos va en modo normal, ya restaurado DEFAULT: con
    // session_replication_role = replica el DELETE no dispara la cascada
    // ON DELETE CASCADE y deja horarios y horas huérfanas (TK-50). Antes
    // salen los bloqueos RESTRICT sin trigger de borrado (las faltas ya
    // salieron en replica, por el trigger de período pagado).
    await owner`delete from public.sanciones`;
    await owner`delete from public.solicitudes_vacaciones`;
    await owner`delete from public.empleados`;
    // Huérfanas de corridas con la limpieza vieja: borrar el horario en
    // modo normal cascada a reglas, tramos y excepciones.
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

    const [categoria] = await owner`
      insert into public.categorias (empresa_id, codigo, nombre, modalidad)
      values (${empresa.id}, ${"M42-" + sufijo}, 'Producción M42', 'MENSUAL') returning id`;
    if (!categoria) throw new Error("Faltan los datos de categoría");
    categoriaId = Number(categoria.id);
    const [precio] = await owner`
      insert into public.categoria_precios (categoria_id, importe, vigente_desde)
      values (${categoriaId}, 10000.00, '2099-01-01') returning id`;
    if (!precio) throw new Error("Faltan los datos de precio");
    const [unidad] = await owner`
      insert into public.unidades_negocio (empresa_id, codigo, nombre)
      values (${empresa.id}, ${"M42U-" + sufijo}, 'Planta M42') returning id`;
    if (!unidad) throw new Error("Faltan los datos de unidad");
    unidadId = Number(unidad.id);
    const [tipoFalta] = await owner`
      insert into public.tipos_falta (empresa_id, codigo, nombre, descuenta_sueldo)
      values (${empresa.id}, ${"F42-" + sufijo}, 'Falta M42', true) returning id`;
    if (!tipoFalta) throw new Error("Falta el tipo de falta");
    tipoFaltaId = Number(tipoFalta.id);

    const crearLegajo = async (nombres: string, dni: string) => {
      const [empleado] = await owner`
        insert into public.empleados (dni, cuit_cuil, cbu, nombres, apellido, fecha_ingreso, forma_pago_default_id)
        values (${dni}, ${"20" + dni.slice(0, 8) + "0"}, '0000000000000000000000', ${nombres}, 'Presentismo',
          '2098-01-01', ${forma.id}) returning id`;
      if (!empleado) throw new Error("Falta el legajo");
      const empleadoId = Number(empleado.id);
      ids.push(empleadoId);
      await owner`
        insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
        values (${empleadoId}, ${categoriaId}, '2098-01-01')`;
      await owner`
        insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
        values (${empleadoId}, ${unidadId}, '2098-01-01')`;
      return empleadoId;
    };
    const legajoA = await crearLegajo("Uno", dniDe(1));
    const legajoB = await crearLegajo("Dos", dniDe(2));
    const legajoC = await crearLegajo("Tres", dniDe(3));
    await owner`update public.empleados set usuario_id = ${EMPLEADO}::uuid where id = ${legajoA}`;

    // Horario L-V para los tres: en enero de 2099 hay 22 jornadas programadas.
    await app.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${RRHH}, true)`;
      for (const empleadoId of [legajoA, legajoB, legajoC]) {
        const [res] = await tx`select private.guardar_horario_empleado(${empleadoId}::bigint,
          ${horarioLv}::text::jsonb) as error`;
        if (res?.error) throw new Error(`horario: ${res.error}`);
      }
    });

    // B: una falta justificada (lunes 05/01) prorratea. C: sin justificar, elimina.
    const [faltaB] = await owner`
      insert into public.faltas (empleado_id, tipo_falta_id, descuenta_sueldo, fecha_desde, fecha_hasta,
        estado_justificacion, justificacion)
      values (${legajoB}, ${tipoFaltaId}, true, '2099-01-05', '2099-01-05', 'SIN_JUSTIFICAR', 'Certificado')
      returning id`;
    if (!faltaB) throw new Error("Falta la falta justificada");
    await owner`update public.faltas set estado_justificacion = 'PENDIENTE_REVISION' where id = ${Number(faltaB.id)}`;
    await owner`update public.faltas set estado_justificacion = 'JUSTIFICADA' where id = ${Number(faltaB.id)}`;
    await owner`
      insert into public.faltas (empleado_id, tipo_falta_id, descuenta_sueldo, fecha_desde, fecha_hasta,
        estado_justificacion)
      values (${legajoC}, ${tipoFaltaId}, true, '2099-01-06', '2099-01-06', 'SIN_JUSTIFICAR')`;

    // UC-45: configuración fija de $1.000 por categoría.
    await crearConfigurarPresentismo({ configurar: (actor, datos) => presentismo.configurar(actor, datos) })(rrhh, {
      categoriaId, forma: "FIJO", base: "SALARIO_BASICO",
      tasa: null, montoCentavos: 100_000, vigenteDesde: "2099-01-01",
    });

    await owner`
      insert into public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
      values (${empresa.id}, 2099, 1, '2099-01-01', '2099-01-31') on conflict do nothing`;
    const [periodo] = await owner`select id from public.periodos_liquidacion where anio = 2099 and mes = 1`;
    if (!periodo) throw new Error("Falta el período de prueba");
    periodoId = idDe<"PeriodoLiquidacion">(Number(periodo.id));

    const generar = () => crearGenerarPlanilla({
      generar: (actor, per) => generacion.generar(actor, per),
    })(rrhh, periodoId!);
    const transicionar = (actor: typeof rrhh, accion: "ENVIAR" | "DEVOLVER", motivo?: string) =>
      crearTransicionarPlanilla({
        transicionar: (a, per, acc, mot) => generacion.transicionar(a, per, acc, mot),
      })(actor, periodoId!, accion, motivo);

    const propuestaDe = async (empleadoIdDel: number) => {
      const [fila] = await owner`
        select pp.* from public.presentismo_propuestas pp
        join public.planillas p on p.id = pp.planilla_id
        where p.periodo_id = ${Number(periodoId)} and pp.empleado_id = ${empleadoIdDel}`;
      if (!fila) throw new Error("Falta la propuesta del empleado");
      return fila;
    };
    const lineaDe = async (empleadoIdDel: number) => {
      const [fila] = await owner`
        select l.* from public.lineas_planilla l
        join public.planillas p on p.id = l.planilla_id
        where p.periodo_id = ${Number(periodoId)} and l.empleado_id = ${empleadoIdDel}`;
      if (!fila) throw new Error("Falta la línea del empleado");
      return fila;
    };
    const detallesDe = async (empleadoIdDel: number) => {
      const linea = await lineaDe(empleadoIdDel);
      if (!linea) return [];
      return owner`
        select * from public.lineas_conceptos
        where linea_planilla_id = ${Number(linea.id)} and descripcion = 'Presentismo'`;
    };

    // 1) Generación: propuestas pendientes, ninguna suma sola (RN-LIQ-39).
    const generado = await generar();
    expect(generado.planillaId).toBeGreaterThan(0);
    const planillaId = idDe<"Planilla">(Number(generado.planillaId));
    const decidirEnPlanilla = (empleadoIdDel: number, accion: "APLICAR" | "DESCARTAR" | "REVERTIR", motivo: string | null = null) =>
      crearDecidirPresentismo({ decidir: (actor, datos) => presentismo.decidir(actor, datos) })(rrhh, {
        planillaId, empleadoId: empleadoIdDel, accion, motivo,
      });
    const propA = await propuestaDe(legajoA);
    expect(propA.estado).toBe("PENDIENTE");
    expect(Number(propA.importe_centavos)).toBe(100_000);
    expect(Number(propA.dias_programados)).toBe(22);
    const propB = await propuestaDe(legajoB);
    expect(Number(propB.importe_centavos)).toBe(95_455); // 100.000 × 21/22, half-up
    expect(Number(propB.faltas_justificadas)).toBe(1);
    const propC = await propuestaDe(legajoC);
    expect(Number(propC.importe_centavos)).toBe(0); // injustificada elimina todo
    expect(Number(propC.faltas_injustificadas)).toBe(1);
    // Sin aplicar, la línea no incluye el presentismo.
    expect((await detallesDe(legajoA)).length).toBe(0);
    const lineaPrelim = await lineaDe(legajoA);
    expect(Number(lineaPrelim.remuneracion_bruta) * 100).toBe(1_033_333);

    // 2) La pendiente bloquea el envío (RN-LIQ-41).
    await expect(transicionar(rrhh, "ENVIAR"))
      .rejects.toMatchObject({ codigo: "LIQ-PRESENTISMO-PENDIENTE" });

    // 3) RRHH aplica una y descarta las otras; al recalcular se conserva.
    await decidirEnPlanilla(legajoA, "APLICAR");
    await decidirEnPlanilla(legajoB, "DESCARTAR", "No corresponde este mes");
    await decidirEnPlanilla(legajoC, "DESCARTAR");
    await generar();
    expect((await propuestaDe(legajoA)).estado).toBe("APLICADO");
    expect((await propuestaDe(legajoB)).estado).toBe("DESCARTADO");
    const detallesA = await detallesDe(legajoA);
    expect(detallesA.length).toBe(1);
    expect(detallesA[0]?.etapa).toBe("BRUTO");
    expect(detallesA[0]?.forma).toBe("FIJO");
    expect(Number(detallesA[0]?.importe) * 100).toBe(100_000);
    expect(Number((await lineaDe(legajoA)).remuneracion_bruta) * 100).toBe(1_133_333);
    expect((await detallesDe(legajoB)).length).toBe(0);

    // 4) Una falta injustificada nueva devuelve la aplicada a pendiente con aviso.
    const [faltaNueva] = await owner`
      insert into public.faltas (empleado_id, tipo_falta_id, descuenta_sueldo, fecha_desde, fecha_hasta,
        estado_justificacion)
      values (${legajoA}, ${tipoFaltaId}, true, '2099-01-07', '2099-01-07', 'SIN_JUSTIFICAR') returning id`;
    if (!faltaNueva) throw new Error("Falta la falta injustificada nueva");
    await generar();
    const propA2 = await propuestaDe(legajoA);
    expect(propA2.estado).toBe("PENDIENTE");
    expect(Number(propA2.avisado)).toBe(1);
    expect(Number(propA2.importe_centavos)).toBe(0);
    expect((await detallesDe(legajoA)).length).toBe(0);
    await expect(transicionar(rrhh, "ENVIAR"))
      .rejects.toMatchObject({ codigo: "LIQ-PRESENTISMO-PENDIENTE" });

    // 5) Sin la falta, vuelve el importe; se aplica y el reintento no duplica.
    await owner`delete from public.faltas where id = ${Number(faltaNueva.id)}`;
    await generar();
    await decidirEnPlanilla(legajoA, "APLICAR");
    await generar();
    await generar();
    const detallesA2 = await detallesDe(legajoA);
    expect(detallesA2.length).toBe(1);
    expect(Number((await lineaDe(legajoA)).neto_pagar) * 100).toBe(1_133_333);

    // 6) Envío, devolución a borrador (las decisiones quedan), nuevo envío y pago.
    await transicionar(rrhh, "ENVIAR");
    await transicionar(rrhh, "DEVOLVER", "Revisar el presentismo");
    await generar();
    expect((await propuestaDe(legajoA)).estado).toBe("APLICADO");
    await transicionar(rrhh, "ENVIAR");
    await crearConfirmarPagoPlanilla({
      confirmarPago: (actor, per, fecha) => generacion.confirmarPago(actor, per, fecha),
    })(finanzas, periodoId, "2099-02-10");

    // 7) Exportación y recibo muestran el presentismo aplicado (etapa bruto).
    const exportacion = await generacion.exportar(rrhh, periodoId);
    if (!exportacion) throw new Error("La exportación no devolvió la planilla pagada");
    const lineaExportada = exportacion.planilla.lineas.find((l) => l.empleadoId === legajoA);
    const detalleExportado = lineaExportada?.detalles.find((d) => d.descripcion === "Presentismo");
    expect(detalleExportado?.etapa).toBe("BRUTO");
    expect(detalleExportado?.forma).toBe("FIJO");
    expect(lineaExportada).toBeTruthy();

    const empleadoActor = {
      ...unUsuario({ perfil: "EMPLEADO", id: EMPLEADO }),
      empleadoId: idDe<"Empleado">(legajoA),
    };
    const recibos = await crearConsultarMisRecibos({
      consultar: (actor) => new DrizzleMisRecibos(db).consultar(actor),
    })(empleadoActor);
    const detalleRecibo = recibos[0]?.conceptos.find((c) => c.descripcion === "Presentismo");
    expect(detalleRecibo?.etapa).toBe("BRUTO");
    expect(Number(detalleRecibo?.importe)).toBe(1000);
  } finally {
    try {
      await owner`set session_replication_role = replica`;
      await owner`update public.empleados set usuario_id = null where usuario_id = ${EMPLEADO}::uuid`;
      await owner`delete from public.presentismo_propuestas pp using public.planillas p,
        public.periodos_liquidacion pe
        where pp.planilla_id = p.id and p.periodo_id = pe.id and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.lineas_conceptos d using public.lineas_planilla l,
        public.planillas p, public.periodos_liquidacion pe
        where d.linea_planilla_id = l.id and l.planilla_id = p.id and p.periodo_id = pe.id
          and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.lineas_planilla l using public.planillas p,
        public.periodos_liquidacion pe
        where l.planilla_id = p.id and p.periodo_id = pe.id and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.planillas using public.periodos_liquidacion pe
        where planillas.periodo_id = pe.id and pe.anio = 2099 and pe.mes = 1`;
      await owner`delete from public.periodos_liquidacion where anio = 2099 and mes = 1`;
      await owner`delete from public.faltas where tipo_falta_id = ${tipoFaltaId}`;
      await owner`delete from public.presentismos where categoria_id = ${categoriaId}`;
      await owner`delete from public.categoria_precios where categoria_id = ${categoriaId}`;
      await owner`delete from public.categorias where id = ${categoriaId}`;
      await owner`delete from public.unidades_negocio where id = ${unidadId}`;
      await owner`delete from public.tipos_falta where id = ${tipoFaltaId}`;
    } catch { /* la limpieza no interrumpe el resultado */ } finally {
      await owner`set session_replication_role = DEFAULT`;
    }
    // Los legajos salen en modo normal, con replica ya restaurada: en
    // replica el DELETE no cascada y deja sus horarios huérfanos (TK-50).
    // Las faltas y las líneas de planilla ya salieron en el bloque anterior.
    try {
      await owner`delete from public.empleados where apellido = 'Presentismo'`;
    } catch { /* la limpieza no interrumpe el resultado */ }
    void ids;
    await owner.end();
    await app.end();
  }
});
