import { randomInt } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearConsultarCalendarioVacaciones } from "@/application/vacaciones/ConsultarCalendarioVacaciones";
import { DrizzleSolicitudesVacaciones } from "@/infrastructure/persistence/drizzle/DrizzleSolicitudesVacaciones";
import { unUsuario } from "@/testing/usuario";

it("UC-27: consulta el calendario del mes con la franja de ausentes", async () => {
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
      values (${dni}, 'Calendario', 'Prueba T4.5', '2020-01-01', ${forma.id}) returning id
    `;
    if (!empleado) throw new Error("No se creó el empleado de prueba");
    await owner`
      insert into public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
      values (${empleado.id}, 2025, '2027-01-04', '2027-01-06', 3, 'APROBADA'),
             (${empleado.id}, 2025, '2027-01-11', '2027-01-11', 1, 'SOLICITADA')
    `;

    const consultar = crearConsultarCalendarioVacaciones(new DrizzleSolicitudesVacaciones(drizzle(app)));
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const calendario = await consultar(actor, "2027-01-01", "2027-01-31", null);

    expect(calendario?.solicitudes).toHaveLength(2);
    expect(calendario?.ausenciasPorDia.find((d) => d.fecha === "2027-01-05")?.cantidad).toBe(1);
    expect(calendario?.ausenciasPorDia.find((d) => d.fecha === "2027-01-11")?.cantidad).toBe(0);
    expect(calendario?.ausenciasPorDia).toHaveLength(31);

    const empleadoActor = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });
    expect(await consultar(empleadoActor, "2027-01-01", "2027-01-31", null)).toBeNull();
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
