import { randomInt, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  crearConsultarCalendario,
  crearConsultarConfirmacionFeriado,
  crearGuardarConfirmacionFeriado,
  crearGuardarDiaCalendario,
} from "@/application/liquidacion/CalendarioFeriados";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleCalendarioFeriados } from "@/infrastructure/persistence/drizzle/DrizzleCalendarioFeriados";
import { unUsuario } from "@/testing/usuario";

const url = process.env.DATABASE_URL_TEST;
const urlApp = process.env.DATABASE_URL_TEST_RRHH;
const esLocal = (valor: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname);
if (!url || !urlApp || !esLocal(url) || !esLocal(urlApp) || new URL(urlApp).username !== "rrhh_app") {
  throw new Error("Se requiere Supabase local.");
}

// Pool propietario con 2 conexiones: el test de carrera retiene una en la
// transacción bloqueada y la limpieza necesita la otra (con 1, un fallo a
// mitad de ese test dejaba la empresa y la membresía sin limpiar).
const conexion = postgres(url, { max: 2 });
const app = postgres(urlApp, { max: 1, prepare: false });
const db: PostgresJsDatabase = drizzle(conexion);
const dbApp: PostgresJsDatabase = drizzle(app);
const registro = new DrizzleCalendarioFeriados(dbApp);

// Usuario de prueba propio (TK-68): esta prueba nunca usa ni muta al RRHH del
// seed (...0102); una membresía extra suya en otra empresa rompía la suite
// pgTAP paralela, que resuelve la empresa activa por membresía única.
const usuarioId = randomUUID();
const emailUsuario = `tk68-feriados-${usuarioId}@example.invalid`;

let empresaId = 0;
let empleadoId = 0;
let rrhh = unUsuario({ perfil: "RRHH", id: usuarioId });

beforeAll(async () => {
  const [sesion] = await app`SELECT current_user AS rol`;
  expect(sesion).toMatchObject({ rol: "rrhh_app" });

  const [empresa] = await db.execute<{ id: string }>(sql`
    insert into public.empresas (nombre) values ('TK68 integración feriados')
    returning id::text as id`);
  empresaId = Number(empresa!.id);
  // La FK de `public.usuarios` exige la fila en Auth: se crea la mínima.
  await db.execute(sql`
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', ${usuarioId}, 'authenticated', 'authenticated',
      ${emailUsuario}, crypt('Tk68.Integracion.2026!', gen_salt('bf')), now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb,
      '', '', '', ''
    )`);
  await db.execute(sql`
    insert into public.usuarios (id, email, nombres, apellido, activo)
    values (${usuarioId}::uuid, ${emailUsuario}, 'Prueba', 'Feriados TK68', true)`);
  await db.execute(sql`
    insert into public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
    select ${empresaId}::bigint, ${usuarioId}::uuid, p.id, true, 'ACTIVA'
    from public.perfiles p where p.codigo = 'RRHH'`);
  const [empleado] = await db.execute<{ id: string }>(sql`
    insert into public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
    select ${empresaId}::bigint, ${String(randomInt(20_000_000, 89_999_999))}, 'Integración', 'Feriado TK68', '2026-01-01', id
    from public.formas_pago where empresa_id = ${empresaId}::bigint limit 1
    returning id::text as id`);
  empleadoId = Number(empleado!.id);
  rrhh = unUsuario({ perfil: "RRHH", id: usuarioId, empresaId });
});

afterAll(async () => {
  if (empresaId > 0) {
    await db.execute(sql`delete from public.certificados_entregados where empleado_id in (select id from public.empleados where empresa_id = ${empresaId}::bigint)`);
    await db.execute(sql`delete from public.vinculos_empleado where empleado_id in (select id from public.empleados where empresa_id = ${empresaId}::bigint)`);
    await db.execute(sql`delete from public.pagos_servicio_independiente where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.validaciones_servicio_independiente where empleado_id in (select id from public.empleados where empresa_id = ${empresaId}::bigint)`);
    await db.execute(sql`delete from public.solicitudes_licencia where empleado_id in (select id from public.empleados where empresa_id = ${empresaId}::bigint)`);
    await db.execute(sql`delete from public.empleados where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.empresa_usuarios where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.unidades_negocio where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.tipos_falta where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.niveles_sancion where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.formas_pago where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.conceptos where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.escalas_antiguedad where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.recargos_horas where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.recibos_entregas where recibo_id in (select id from public.recibos_emitidos where empresa_id = ${empresaId}::bigint)`);
    await db.execute(sql`delete from public.recibos_emitidos where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.tipos_licencia where empresa_id = ${empresaId}::bigint`);
    await db.execute(sql`delete from public.empresas where id = ${empresaId}::bigint`);
  }
  await db.execute(sql`delete from public.usuarios where id = ${usuarioId}::uuid`);
  await db.execute(sql`delete from auth.users where id = ${usuarioId}::uuid`);
  await Promise.all([conexion.end(), app.end()]);
});

it("TK-68 · UC-75/76: RRHH carga el feriado, confirma tramos, corrige y el duplicado se rechaza", async () => {
  const guardarDia = crearGuardarDiaCalendario(registro);
  await expect(guardarDia(rrhh, { fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL" }))
    .resolves.toBeUndefined();
  await expect(guardarDia(rrhh, { fecha: "2026-12-25", nombre: "Otra vez", tipo: "DIA_NO_LABORABLE" }))
    .rejects.toMatchObject({ codigo: "FER-CALENDARIO-DUPLICADO" });

  const calendario = await crearConsultarCalendario(registro)(rrhh, "2026-12-01", "2026-12-31");
  expect(calendario).toEqual([
    expect.objectContaining({ fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL" }),
  ]);
  const diaId = calendario[0]!.id;
  const legajo = idDe<"Empleado">(empleadoId);

  // Sin confirmación: null. Al confirmar un turno que cruza medianoche: 360 minutos efectivos.
  await expect(crearConsultarConfirmacionFeriado(registro)(rrhh, legajo, diaId)).resolves.toBeNull();
  const guardar = crearGuardarConfirmacionFeriado(registro);
  await expect(guardar(rrhh, {
    empleadoId: legajo, calendarioId: diaId, tramos: [{ desde: 1320, hasta: 240 }], motivo: "Turno 22 a 04",
  })).resolves.toBeUndefined();
  await expect(crearConsultarConfirmacionFeriado(registro)(rrhh, legajo, diaId)).resolves.toMatchObject({
    estado: "CONFIRMADA_CON_TRABAJO",
    minutosEfectivos: 360,
    tramos: [{ desde: 1320, hasta: 240 }],
    motivo: "Turno 22 a 04",
  });

  // Corregir a «no trabajó» reemplaza los tramos y queda auditado por la base.
  await expect(guardar(rrhh, {
    empleadoId: legajo, calendarioId: diaId, tramos: [], motivo: "Al final no trabajó",
  })).resolves.toBeUndefined();
  await expect(crearConsultarConfirmacionFeriado(registro)(rrhh, legajo, diaId)).resolves.toMatchObject({
    estado: "CONFIRMADA_SIN_TRABAJO",
    minutosEfectivos: 0,
    tramos: [],
  });
});

it("TK-68 · carrera: confirmar espera el bloqueo de la fila del calendario y guarda sobre la reclasificación", async () => {
  const calendario = await crearConsultarCalendario(registro)(rrhh, "2026-12-01", "2026-12-31");
  const diaId = calendario[0]!.id;
  const legajo = idDe<"Empleado">(empleadoId);

  // Una corrección concurrente bloquea la fila del día y lo reclasifica a no
  // laborable sin commitear. Guardar una confirmación debe esperar ese
  // bloqueo (misma llave) y, al avanzar, guardar contra el día reclasificado
  // en vez de operar sobre la foto anterior. Desde TK-103 la confirmación de
  // tramos rige también para días no laborables (RN-LIQ-48).
  let liberar = () => { /* se reemplaza al tomar el candado */ };
  const puerta = new Promise<void>((resolve) => { liberar = resolve; });
  let avisarCandado = () => { /* se reemplaza al tomar el candado */ };
  const candadoTomado = new Promise<void>((resolve) => { avisarCandado = resolve; });
  const transaccion = conexion.begin(async (tx) => {
    await tx`select id from public.calendario_empresa where id = ${diaId}::bigint for update`;
    await tx`update public.calendario_empresa set tipo = 'DIA_NO_LABORABLE' where id = ${diaId}::bigint`;
    avisarCandado();
    await puerta;
  });
  await candadoTomado;

  const intento = crearGuardarConfirmacionFeriado(registro)(rrhh, {
    empleadoId: legajo, calendarioId: diaId, tramos: [{ desde: 480, hasta: 720 }], motivo: "Carrera",
  }).then(() => "guardado", (error: unknown) => (error as { codigo?: string }).codigo ?? "error");
  try {
    const duranteEspera = await Promise.race([
      intento.then(() => "resuelto"),
      new Promise<string>((resolve) => { setTimeout(() => resolve("bloqueado"), 1500); }),
    ]);
    expect(duranteEspera).toBe("bloqueado");
  } finally {
    liberar();
  }
  await transaccion;
  await expect(intento).resolves.toBe("guardado");
  await expect(crearConsultarCalendario(registro)(rrhh, "2026-12-01", "2026-12-31")).resolves.toEqual([
    expect.objectContaining({ id: diaId, tipo: "DIA_NO_LABORABLE" }),
  ]);
  await expect(crearConsultarConfirmacionFeriado(registro)(rrhh, legajo, diaId)).resolves.toMatchObject({
    estado: "CONFIRMADA_CON_TRABAJO",
    tramos: [{ desde: 480, hasta: 720 }],
  });
});

it("TK-68 · RN-AUT-03: un empleado sin el permiso no confirma ni por la aplicación", async () => {
  const empleadoActor = unUsuario({
    perfil: "EMPLEADO", id: usuarioId, empresaId,
  });
  await expect(crearGuardarConfirmacionFeriado(registro)(empleadoActor, {
    empleadoId: idDe<"Empleado">(empleadoId), calendarioId: 1, tramos: [], motivo: "Intento",
  })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
});
