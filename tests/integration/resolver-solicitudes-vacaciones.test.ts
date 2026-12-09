import { randomInt } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  crearAprobarSolicitudVacaciones, crearCancelarSolicitudVacaciones,
  crearConsultarSolicitudesRevision, crearRechazarSolicitudVacaciones,
} from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import { DrizzleSolicitudesVacaciones } from "@/infrastructure/persistence/drizzle/DrizzleSolicitudesVacaciones";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

it("UC-25/26 · RN-VAC-08/09/10/11: aprueba, rechaza y cancela solicitudes", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const dni = String(randomInt(10_000_000, 89_000_000));
  try {
    const [forma] = await owner`select id from public.formas_pago order by id limit 1`;
    if (!forma) throw new Error("Faltan los datos locales");
    const [empleado] = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${dni}, 'Revisable', 'Prueba T4.4', '2020-01-01', ${forma.id}) returning id
    `;
    if (!empleado) throw new Error("No se creó el empleado de prueba");
    await owner`
      insert into public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
      values (${empleado.id}, 2025, 21, 6, 365)
    `;
    await owner`
      insert into public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
      values (${empleado.id}, 2025, '2027-01-04', '2027-01-08', 5, 'SOLICITADA'),
             (${empleado.id}, 2025, '2027-01-07', '2027-01-10', 4, 'SOLICITADA'),
             (${empleado.id}, 2025, '2027-02-01', '2027-02-03', 3, 'SOLICITADA')
    `;
    const filas = await owner`
      select id, fecha_desde::text as desde from public.solicitudes_vacaciones where empleado_id = ${empleado.id} order by fecha_desde
    `;
    const porDesde = new Map(filas.map((f) => [f.desde, idDe<"SolicitudVacaciones">(Number(f.id))]));
    const primera = porDesde.get("2027-01-04");
    const solapada = porDesde.get("2027-01-07");
    const tercera = porDesde.get("2027-02-01");
    if (!primera || !solapada || !tercera) throw new Error("Faltan las solicitudes de prueba");

    const db = drizzle(app);
    const registro = new DrizzleSolicitudesVacaciones(db);
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const aprobar = crearAprobarSolicitudVacaciones(registro);
    const rechazar = crearRechazarSolicitudVacaciones(registro);
    const cancelar = crearCancelarSolicitudVacaciones(registro);

    await aprobar(actor, primera);
    await expect(aprobar(actor, solapada)).rejects.toMatchObject({ codigo: "VAC-SOLAPADA" });
    await expect(rechazar(actor, solapada, "  ")).rejects.toMatchObject({ codigo: "VAC-MOTIVO-REQUERIDO" });
    await rechazar(actor, solapada, "Cubre el equipo");

    const pendientes = await crearConsultarSolicitudesRevision(registro)(actor, "pendientes");
    expect(pendientes.map((s) => s.id)).toContain(Number(tercera));
    expect(pendientes.map((s) => s.id)).not.toContain(Number(solapada));

    await cancelar(actor, tercera, "Cambio de planes");
    const [terceraFila] = await owner`
      select estado, comentario_cancelacion from public.solicitudes_vacaciones where id = ${Number(tercera)}
    `;
    expect(terceraFila).toMatchObject({ estado: "CANCELADA", comentario_cancelacion: "Cambio de planes" });

    const historial = await crearConsultarSolicitudesRevision(registro)(actor, "historial");
    expect(historial.find((s) => s.id === Number(solapada))?.motivoRechazo).toBe("Cubre el equipo");
  } finally {
    await owner`
      delete from public.solicitudes_vacaciones s
      using public.empleados e
      where e.id = s.empleado_id and e.dni = ${dni}
    `;
    await owner`delete from public.empleados where dni = ${dni}`;
    await owner.end();
    await app.end();
  }
});
