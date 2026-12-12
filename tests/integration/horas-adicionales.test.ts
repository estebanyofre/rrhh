import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import { crearCruceDeFalta } from "@/application/disciplina/CruceDeFalta";
import { crearCargarHorasAdicionales } from "@/application/liquidacion/CargarHorasAdicionales";
import { crearConsultarHorasAdicionales } from "@/application/liquidacion/ConsultarHorasAdicionales";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleLectorCruceFalta } from "@/infrastructure/persistence/drizzle/DrizzleLectorCruceFalta";
import { DrizzleLectorHorarios } from "@/infrastructure/persistence/drizzle/DrizzleLectorHorarios";
import { DrizzleLectorHorasAdicionales } from "@/infrastructure/persistence/drizzle/DrizzleLectorHorasAdicionales";
import { DrizzleRegistroHorasAdicionales } from "@/infrastructure/persistence/drizzle/DrizzleRegistroHorasAdicionales";
import { DrizzleRegistroHorarios } from "@/infrastructure/persistence/drizzle/DrizzleRegistroHorarios";
import { unUsuario } from "@/testing/usuario";

const url = process.env.DATABASE_URL_TEST;
const urlApp = process.env.DATABASE_URL_TEST_RRHH;
const esLocal = (valor: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname);
if (!url || !urlApp || !esLocal(url) || !esLocal(urlApp) || new URL(urlApp).username !== "rrhh_app") {
  throw new Error("Se requiere Supabase local.");
}

const conexion = postgres(url, { max: 1 });
const app = postgres(urlApp, { max: 1, prepare: false });
const db: PostgresJsDatabase = drizzle(conexion);
const dbApp: PostgresJsDatabase = drizzle(app);
const registro = new DrizzleRegistroHorasAdicionales(dbApp);
const lector = new DrizzleLectorHorasAdicionales(dbApp);
const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1], id: "00000000-0000-4000-8000-000000000104" });

beforeAll(async () => {
  const [sesion] = await app`SELECT current_user AS rol`;
  expect(sesion).toMatchObject({ rol: "rrhh_app" });
});
/** Legajos creados por esta prueba, para borrarlos al final (TK-50). */
const creados: number[] = [];

afterAll(async () => {
  // TK-50: antes estos legajos quedaban y otra prueba los barreaba en
  // replica, dejando sus horas y horarios huérfanos. Primero sale la
  // falta del cruce (FK RESTRICT) y después los legajos en modo normal,
  // para que la cascada limpie horas adicionales y horarios.
  for (const id of creados) {
    await db.execute(sql`delete from public.faltas where empleado_id = ${id}::bigint`);
  }
  for (const id of creados) {
    await db.execute(sql`delete from public.empleados where id = ${id}::bigint`);
  }
  await Promise.all([conexion.end(), app.end()]);
});

async function crearEmpleado(): Promise<number> {
  const dni = String(randomInt(20_000_000, 89_999_999));
  const [empleado] = await db.execute<{ id: string }>(sql`
    insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
    select ${dni}, 'M22', 'Integración', '2020-01-01',
      (select id from public.formas_pago order by id limit 1)
    returning id::text as id`);
  if (!empleado) throw new Error("No se creó el empleado de prueba.");
  const id = Number(empleado.id);
  creados.push(id);
  return id;
}

it("UC-42: RRHH carga horas adicionales, el listado las expone y la duplicada se rechaza", async () => {
  const empleadoId = idDe<"Empleado">(await crearEmpleado());
  const cargar = crearCargarHorasAdicionales(registro);
  await expect(cargar(rrhh, {
    empleadoId, fecha: "2026-12-15", modo: "MINUTOS", minutos: 120, tramo: null, motivo: "Cobertura de ausencia",
  })).resolves.toBeUndefined();

  // RN-HOR-11 · anti-reintento: la carga idéntica (doble envío) se rechaza.
  await expect(cargar(rrhh, {
    empleadoId, fecha: "2026-12-15", modo: "MINUTOS", minutos: 120, tramo: null, motivo: "Cobertura de ausencia",
  })).rejects.toMatchObject({ codigo: "HOR-HORA-DUPLICADA" });

  // RN-HOR-11: tramo solapado en la misma fecha se rechaza; el contiguo entra.
  await expect(cargar(rrhh, {
    empleadoId, fecha: "2026-12-16", modo: "TRAMO", minutos: null,
    tramo: { desde: 540, hasta: 720 }, motivo: "Apoyo en campaña",
  })).resolves.toBeUndefined();
  await expect(cargar(rrhh, {
    empleadoId, fecha: "2026-12-16", modo: "TRAMO", minutos: null,
    tramo: { desde: 660, hasta: 60 }, motivo: "Nocturno que pisa el diurno",
  })).rejects.toMatchObject({ codigo: "HOR-HORA-SOLAPADA" });
  await expect(cargar(rrhh, {
    empleadoId, fecha: "2026-12-16", modo: "TRAMO", minutos: null,
    tramo: { desde: 720, hasta: 900 }, motivo: "Continuación del apoyo",
  })).resolves.toBeUndefined();

  const vista = await crearConsultarHorasAdicionales(lector)(rrhh, empleadoId);
  // Orden: más nueva primero; la fecha 16 tiene dos tramos no solapados.
  expect(vista?.cargas.map((c) => [c.fecha, c.modo, c.tramo?.desde ?? null])).toEqual([
    ["2026-12-16", "TRAMO", 720],
    ["2026-12-16", "TRAMO", 540],
    ["2026-12-15", "MINUTOS", null],
  ]);
});

it("UC-42 · RN-AUT-04: el jefe carga solo dentro de su unidad", async () => {
  const [unidad] = await db.execute<{ id: string }>(sql`
    insert into public.unidades_negocio (empresa_id, codigo, nombre)
    select id, 'M22JEFE' || floor(random() * 100000)::text, 'Unidad jefe M22'
    from public.empresas limit 1 returning id::text as id`);
  const empleadoId = await crearEmpleado();
  await db.execute(sql`
    insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
    values (${empleadoId}::bigint, ${Number(unidad!.id)}::bigint, '2020-01-01')`);
  await db.execute(sql`
    insert into public.usuario_unidad_negocio (usuario_id, unidad_negocio_id)
    values ('00000000-0000-4000-8000-000000000104'::uuid, ${Number(unidad!.id)}::bigint)`);
  const [otro] = await db.execute<{ id: string }>(sql`
    select id::text as id from public.empleados
    where usuario_id is null and id <> ${empleadoId} order by id desc limit 1`);
  const fuera = Number(otro!.id);

  await expect(crearCargarHorasAdicionales(registro)(jefe, {
    empleadoId: idDe<"Empleado">(empleadoId), fecha: "2026-12-17", modo: "MINUTOS",
    minutos: 60, tramo: null, motivo: "Extra de su unidad",
  })).resolves.toBeUndefined();
  await expect(crearCargarHorasAdicionales(registro)(jefe, {
    empleadoId: idDe<"Empleado">(fuera), fecha: "2026-12-17", modo: "MINUTOS",
    minutos: 60, tramo: null, motivo: "Fuera de su unidad",
  })).rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
});

it("UC-19 · RN-FAL-11 a 13: el cruce de una falta con la jornada expone minutos y descuento", async () => {
  const empleadoId = await crearEmpleado();
  const idHorario = idDe<"Empleado">(empleadoId);
  const horarios = new DrizzleRegistroHorarios(dbApp);
  // Horario semanal fijo L-V 09:00–17:00 con pausa (420 min), vigente desde la fecha de la falta.
  await expect(horarios.guardar(rrhh, idHorario, {
    vigenteDesde: "2026-02-02",
    semanasCiclo: 1,
    reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
      diaSemana, semanaCiclo: 1,
      tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }],
    })),
    reglasMensuales: [],
    excepciones: [],
  })).resolves.toBeUndefined();

  const [falta] = await db.execute<{ id: string }>(sql`
    insert into public.faltas (empleado_id, tipo_falta_id, descuenta_sueldo, fecha_desde, fecha_hasta)
    select ${empleadoId}::bigint, tf.id, true, '2026-02-05', '2026-02-06'
    from public.tipos_falta tf where tf.codigo = 'ENFERMEDAD' limit 1
    returning id::text as id`);
  const faltaId = idDe<"Falta">(Number(falta!.id));

  const cruce = await crearCruceDeFalta(new DrizzleLectorCruceFalta(dbApp, new DrizzleLectorHorarios(dbApp)))(
    rrhh, faltaId);
  expect(cruce?.diasDeTrabajo.map((d) => d.fecha)).toEqual(["2026-02-05", "2026-02-06"]);
  expect(cruce?.minutosFaltados).toBe(840);
  expect(cruce?.minutosQueDescuentan).toBe(840);

  // RN-FAL-13: justificar la falta deja los minutos en pantalla sin descuento
  // (por la transición válida del modelo: pendiente y luego justificada).
  await db.execute(sql`
    update public.faltas set justificacion = 'Con certificado', estado_justificacion = 'PENDIENTE_REVISION'
    where id = ${falta!.id}::bigint`);
  await db.execute(sql`
    update public.faltas set estado_justificacion = 'JUSTIFICADA'
    where id = ${falta!.id}::bigint`);
  const justificada = await crearCruceDeFalta(new DrizzleLectorCruceFalta(dbApp, new DrizzleLectorHorarios(dbApp)))(
    rrhh, faltaId);
  expect(justificada?.minutosFaltados).toBe(840);
  expect(justificada?.minutosQueDescuentan).toBe(0);
});
