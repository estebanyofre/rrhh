import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it, vi } from "vitest";
import {
  crearAprobarSolicitudVacaciones, crearRechazarSolicitudVacaciones, type AvisoSolicitudVacaciones,
} from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import { DrizzleSolicitudesVacaciones } from "@/infrastructure/persistence/drizzle/DrizzleSolicitudesVacaciones";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

it("T7.2 · UC-25: aprobar y rechazar avisan al correo del legajo con rrhh_app", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  if (!ownerUrl || !appUrl || new URL(appUrl).username !== "rrhh_app") throw new Error("Se requiere Supabase local con rrhh_app.");
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const db = drizzle(owner);
  const nombreEmpresa = `Prueba aviso ${randomInt(10_000_000, 89_000_000)}`;
  const avisos: AvisoSolicitudVacaciones[] = [];
  const correo = { enviarAvisoSolicitud: vi.fn(async (aviso: AvisoSolicitudVacaciones) => { avisos.push(aviso); }) };
  try {
    const [empresa] = await db.execute(sql`insert into public.empresas (nombre) values (${nombreEmpresa}) returning id`);
    if (!empresa) throw new Error("No se creó la empresa de prueba.");
    const [unidad] = await db.execute(sql`
      insert into public.unidades_negocio (empresa_id, codigo, nombre) values (${empresa.id}, 'AV-1', 'Unidad aviso') returning id
    `);
    const [forma] = await db.execute(sql`
      select id from public.formas_pago where empresa_id = ${empresa.id} order by id limit 1
    `);
    if (!unidad || !forma) throw new Error("No se creó la unidad o la forma de pago de prueba.");
    const [empleado] = await db.execute(sql`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, email)
      values (${String(randomInt(10_000_000, 89_000_000))}, 'Ana', 'Aviso', '2025-01-01', ${forma.id}, 'ana.aviso@example.com')
      returning id
    `);
    if (!empleado) throw new Error("No se creó la empleada de prueba.");
    await db.execute(sql`
      insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
      values (${empleado.id}, ${unidad.id}, '2025-01-01')
    `);
    await db.execute(sql`
      insert into public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
      values (${empleado.id}, 2027, 14, 1, 300)
    `);
    const solicitudes = await db.execute<{ id: string }>(sql`
      insert into public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
      values (${empleado.id}, 2027, '2027-01-05', '2027-01-09', 5, 'SOLICITADA'),
             (${empleado.id}, 2027, '2027-02-01', '2027-02-03', 3, 'SOLICITADA')
      returning id
    `);
    const [primera, segunda] = [...solicitudes] as [{ id: string }, { id: string }];
    if (!primera || !segunda) throw new Error("No se crearon las solicitudes de prueba.");

    const registro = new DrizzleSolicitudesVacaciones(drizzle(app));
    const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    await crearAprobarSolicitudVacaciones(registro, correo)(rrhh, idDe<"SolicitudVacaciones">(Number(primera.id)));
    await crearRechazarSolicitudVacaciones(registro, correo)(
      rrhh, idDe<"SolicitudVacaciones">(Number(segunda.id)), "  Cubre el equipo  ",
    );

    expect(avisos).toEqual([
      {
        email: "ana.aviso@example.com", nombres: "Ana Aviso", desde: "2027-01-05", hasta: "2027-01-09", dias: 5,
        resultado: "APROBADA",
      },
      {
        email: "ana.aviso@example.com", nombres: "Ana Aviso", desde: "2027-02-01", hasta: "2027-02-03", dias: 3,
        resultado: "RECHAZADA", motivo: "Cubre el equipo",
      },
    ]);
  } finally {
    try {
      await owner.begin(async (tx) => {
        const [empresa] = await tx`select id from public.empresas where nombre = ${nombreEmpresa}`;
        if (!empresa) return;
        await tx`delete from public.solicitudes_vacaciones where empleado_id in
          (select id from public.empleados where email = 'ana.aviso@example.com')`;
        await tx`delete from public.vacaciones_saldos where empleado_id in
          (select id from public.empleados where email = 'ana.aviso@example.com')`;
        await tx`delete from public.certificados_entregados where empleado_id in
          (select id from public.empleados where email = 'ana.aviso@example.com')`;
        await tx`delete from public.vinculos_empleado where empleado_id in
          (select id from public.empleados where email = 'ana.aviso@example.com')`;
        await tx`delete from public.pagos_servicio_independiente where empresa_id = ${empresa.id}`;
        await tx`delete from public.validaciones_servicio_independiente where empleado_id in
          (select id from public.empleados where email = 'ana.aviso@example.com')`;
        await tx`delete from public.solicitudes_licencia where empleado_id in
          (select id from public.empleados where email = 'ana.aviso@example.com')`;
        await tx`delete from public.empleados where email = 'ana.aviso@example.com'`;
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
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
