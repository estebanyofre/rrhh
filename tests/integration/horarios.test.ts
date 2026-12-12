import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import { crearConsultarHorario } from "@/application/personal/ConsultarHorario";
import { crearConfigurarHorario } from "@/application/personal/ConfigurarHorario";
import { crearAgregarExcepcionHorario, crearQuitarExcepcionHorario } from "@/application/personal/GestionarExcepcionHorario";
import { crearPrevisualizarJornadas } from "@/application/personal/PrevisualizarJornadas";
import { DrizzleLectorHorarios } from "@/infrastructure/persistence/drizzle/DrizzleLectorHorarios";
import { DrizzleRegistroHorarios } from "@/infrastructure/persistence/drizzle/DrizzleRegistroHorarios";
import { idDe } from "@/domain/shared/Ids";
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
const registro = new DrizzleRegistroHorarios(dbApp);
const lector = new DrizzleLectorHorarios(dbApp);
const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
const finanzas = unUsuario({ perfil: "FINANZAS", id: "00000000-0000-4000-8000-000000000103" });
const empleadoUsuario = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });

/** Legajo del seed vinculado al usuario empleado, para restaurarlo al final. */
let legajoVinculadoDelSeed: string | null = null;
/** Legajos creados por esta prueba, para borrarlos al final (TK-50). */
const creados: number[] = [];

afterAll(async () => {
  // Libera el legajo de la prueba y deja el vínculo del seed como estaba.
  await db.execute(sql`update public.empleados set usuario_id = null where usuario_id = ${empleadoUsuario.id}`);
  if (legajoVinculadoDelSeed !== null) {
    await db.execute(sql`update public.empleados set usuario_id = ${empleadoUsuario.id} where id = ${legajoVinculadoDelSeed}::bigint`);
  }
  // TK-50: antes estos legajos quedaban y otra prueba los barreaba en
  // replica, dejando sus horarios huérfanos. Salen en modo normal y la
  // cascada limpia horarios, reglas, tramos y excepciones.
  for (const id of creados) {
    await db.execute(sql`delete from public.empleados where id = ${id}::bigint`);
  }
  await Promise.all([conexion.end(), app.end()]);
});

const definicionAdministrativo = {
  vigenteDesde: "2026-01-05",
  semanasCiclo: 1,
  reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
    diaSemana,
    semanaCiclo: 1,
    tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }],
  })),
  reglasMensuales: [],
  excepciones: [],
};

async function crearEmpleado(vinculado: boolean): Promise<number> {
  const dni = String(randomInt(10_000_000, 89_000_000));
  const [empleado] = await db.execute<{ id: string }>(sql`
    insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
    select ${dni}, 'M21', 'Integración', '2020-01-01',
      (select id from public.formas_pago order by id limit 1),
      ${vinculado ? empleadoUsuario.id : null}
    returning id::text as id`);
  if (!empleado) throw new Error("No se creó el empleado de prueba.");
  const id = Number(empleado.id);
  creados.push(id);
  return id;
}

it("UC-41: RRHH guarda el horario, la lectura respeta el alcance y el cálculo usa el horario", async () => {
  const empleadoId = idDe<"Empleado">(await crearEmpleado(false));
  await expect(crearConfigurarHorario(registro)(rrhh, empleadoId, definicionAdministrativo)).resolves.toBeUndefined();

  // RN-HOR-09: la vista expone la vigencia; el legajo sin horario queda vacío.
  const vista = await crearConsultarHorario(lector)(rrhh, empleadoId);
  expect(vista).not.toBeNull();
  expect(vista?.vigencias).toHaveLength(1);
  expect(vista?.vigencias[0]).toMatchObject({ vigenteDesde: "2026-01-05", vigenteHasta: null, semanasCiclo: 1 });

  // UC-41: la previsualización calcula con el horario guardado.
  const jornadas = await crearPrevisualizarJornadas(lector)(rrhh, empleadoId, "2026-01-05", "2026-01-11");
  expect(jornadas?.map((j) => j.minutos)).toEqual([420, 420, 420, 420, 420, 0, 0]);

  // RN-HOR-08: agregar un feriado y quitarlo.
  await expect(crearAgregarExcepcionHorario(registro)(rrhh, empleadoId,
    { fecha: "2026-01-07", sinJornada: true, tramos: [] })).resolves.toBeUndefined();
  const conFeriado = await crearPrevisualizarJornadas(lector)(rrhh, empleadoId, "2026-01-07", "2026-01-07");
  expect(conFeriado?.[0]).toMatchObject({ minutos: 0, fuente: "EXCEPCION" });
  await expect(crearQuitarExcepcionHorario(registro)(rrhh, empleadoId, "2026-01-07")).resolves.toBeUndefined();
  const sinFeriado = await crearPrevisualizarJornadas(lector)(rrhh, empleadoId, "2026-01-07", "2026-01-07");
  expect(sinFeriado?.[0]).toMatchObject({ minutos: 420, fuente: "SEMANAL" });
});

it("UC-41 · RN-HOR-01: la segunda vigencia cierra la anterior; el fallo revierte el cierre", async () => {
  const empleadoId = idDe<"Empleado">(await crearEmpleado(false));
  await crearConfigurarHorario(registro)(rrhh, empleadoId, definicionAdministrativo);

  // RN-HOR-01: una fecha anterior o igual a la abierta se rechaza sin cambios.
  await expect(crearConfigurarHorario(registro)(rrhh, empleadoId,
    { ...definicionAdministrativo, vigenteDesde: "2026-01-05" }))
    .rejects.toMatchObject({ codigo: "HOR-VIGENCIA-SOLAPADA" });
  const trasFallo = await crearConsultarHorario(lector)(rrhh, empleadoId);
  expect(trasFallo?.vigencias).toHaveLength(1);
  expect(trasFallo?.vigencias[0]).toMatchObject({ vigenteHasta: null });

  // RN-HOR-01: la vigencia posterior cierra la anterior el día previo.
  await crearConfigurarHorario(registro)(rrhh, empleadoId,
    { ...definicionAdministrativo, vigenteDesde: "2027-01-04" });
  const vigencias = await crearConsultarHorario(lector)(rrhh, empleadoId);
  expect(vigencias?.vigencias).toHaveLength(2);
  // La consulta devuelve las vigencias de la más nueva a la más vieja.
  expect(vigencias?.vigencias.map((v) => [v.vigenteDesde, v.vigenteHasta])).toEqual([
    ["2027-01-04", null],
    ["2026-01-05", "2027-01-03"],
  ]);
});

it("UC-41 · RN-AUT-03/04: Finanzas no escribe y el empleado solo ve su propio legajo", async () => {
  // El legajo vinculado al usuario del seed puede quedar ocupado por la demo:
  // se libera, se vincula a un legajo propio de esta prueba y se restaura al final.
  const [delSeed] = await db.execute<{ id: string }>(sql`
    select id::text as id from public.empleados where usuario_id = ${empleadoUsuario.id} limit 1`);
  legajoVinculadoDelSeed = delSeed?.id ?? null;
  await db.execute(sql`update public.empleados set usuario_id = null where usuario_id = ${empleadoUsuario.id}`);
  const propio = await crearEmpleado(true);
  const ajeno = await crearEmpleado(false);
  await crearConfigurarHorario(registro)(rrhh, idDe<"Empleado">(propio), definicionAdministrativo);

  await expect(crearConfigurarHorario(registro)(finanzas, idDe<"Empleado">(propio), definicionAdministrativo))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  await expect(crearAgregarExcepcionHorario(registro)(empleadoUsuario, idDe<"Empleado">(propio),
    { fecha: "2026-01-07", sinJornada: true, tramos: [] }))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });

  // El empleado vinculado ve su horario, pero no puede leer otro legajo.
  const miVista = await crearConsultarHorario(lector)(empleadoUsuario, idDe<"Empleado">(propio));
  expect(miVista?.vigencias).toHaveLength(1);
  const vistaAjena = await crearConsultarHorario(lector)(empleadoUsuario, idDe<"Empleado">(ajeno));
  expect(vistaAjena).toBeNull();
  await expect(crearPrevisualizarJornadas(lector)(empleadoUsuario, idDe<"Empleado">(ajeno), "2026-01-05", "2026-01-06"))
    .resolves.toBeNull();
});
