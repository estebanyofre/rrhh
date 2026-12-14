import { randomInt } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearSolicitarVacaciones } from "@/application/vacaciones/SolicitarVacaciones";
import { crearConsultarVacacionesEmpleado } from "@/application/vacaciones/ConsultarVacacionesEmpleado";
import { DrizzleSolicitudesVacaciones } from "@/infrastructure/persistence/drizzle/DrizzleSolicitudesVacaciones";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

it("UC-24 · RN-VAC-05/06/07: solicita vacaciones y las consulta con el saldo pendiente", async () => {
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
      values (${dni}, 'Solicitante', 'Prueba T4.3', '2020-01-01', ${forma.id}) returning id
    `;
    if (!empleado) throw new Error("No se creó el empleado de prueba");
    await owner`
      insert into public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
      values (${empleado.id}, 2025, 21, 6, 365)
    `;

    const db = drizzle(app);
    const registro = new DrizzleSolicitudesVacaciones(db);
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const solicitar = crearSolicitarVacaciones(registro, () => "2026-06-01");
    const datos = {
      empleadoId: idDe<"Empleado">(Number(empleado.id)),
      // TK-71: dentro de la ventana del período 2025 y con tramo de 7 días.
      anioPeriodo: 2025, desde: "2026-01-04", hasta: "2026-01-10", comentario: "Inicio de año",
    };

    await expect(solicitar(actor, { ...datos, anioPeriodo: 2026 }))
      .rejects.toMatchObject({ codigo: "VAC-PERIODO-NO-DISPONIBLE" });
    await expect(solicitar(actor, { ...datos, hasta: "2026-02-08" }))
      .rejects.toMatchObject({ codigo: "VAC-SALDO-INSUFICIENTE" });

    await solicitar(actor, datos);

    const [fila] = await owner`
      select dias, estado, comentario_solicitud, solicitada_por
      from public.solicitudes_vacaciones where empleado_id = ${empleado.id}
    `;
    expect(fila).toMatchObject({
      dias: 7, estado: "SOLICITADA", comentario_solicitud: "Inicio de año",
      solicitada_por: "00000000-0000-4000-8000-000000000102",
    });

    const vista = await crearConsultarVacacionesEmpleado(registro)(actor, datos.empleadoId);
    expect(vista?.saldos).toContainEqual({
      anioPeriodo: 2025, diasCorresponden: 21, diasUsados: 0, diasPendientes: 21, disponible: true,
    });
    expect(vista?.solicitudes).toHaveLength(1);
    expect(vista?.solicitudes[0]).toMatchObject({ dias: 7, estado: "SOLICITADA", desde: "2026-01-04" });

    // M1.4: Admin carga pendiente para otro empleado, con el actor auditado.
    const admin = unUsuario({ perfil: "ADMIN", id: "00000000-0000-4000-8000-000000000101" });
    await solicitar(admin, { ...datos, desde: "2026-01-12", hasta: "2026-01-18", comentario: "Cargada por Admin" });
    const [deAdmin] = await owner`
      select solicitada_por, estado, dias from public.solicitudes_vacaciones
      where empleado_id = ${empleado.id} and fecha_desde = '2026-01-12'
    `;
    expect(deAdmin).toMatchObject({
      solicitada_por: "00000000-0000-4000-8000-000000000101", estado: "SOLICITADA", dias: 7,
    });

    // M1.4: la autogestión carga para sí y audita al propio usuario como actor.
    await owner`
      update public.empleados set usuario_id = '00000000-0000-4000-8000-000000000105'
      where id = ${empleado.id}
    `;
    const empleadoActor = {
      ...unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" }),
      empleadoId: datos.empleadoId,
    };
    await solicitar(empleadoActor, { ...datos, desde: "2026-01-19", hasta: "2026-01-25", comentario: null });
    const [propia] = await owner`
      select solicitada_por, estado, dias from public.solicitudes_vacaciones
      where empleado_id = ${empleado.id} and fecha_desde = '2026-01-19'
    `;
    expect(propia).toMatchObject({
      solicitada_por: "00000000-0000-4000-8000-000000000105", estado: "SOLICITADA", dias: 7,
    });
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
