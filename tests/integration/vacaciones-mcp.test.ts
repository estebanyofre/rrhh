import { createHash, randomInt, randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it, vi } from "vitest";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import {
  crearAprobarSolicitudVacacionesMcp, crearCancelarSolicitudVacacionesMcp,
  crearRechazarSolicitudVacacionesMcp,
} from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import { crearSolicitarVacacionesMcp } from "@/application/vacaciones/SolicitarVacaciones";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleGestionConexionesMcp } from "@/infrastructure/persistence/drizzle/DrizzleGestionConexionesMcp";
import { DrizzleSolicitudesVacaciones } from "@/infrastructure/persistence/drizzle/DrizzleSolicitudesVacaciones";
import { unUsuario } from "@/testing/usuario";

function sello(conexionId: string, clave: string, payload: unknown): SelloEscrituraMcp {
  return {
    conexionId,
    claveIdempotencia: clave,
    huellaPayload: createHash("sha256").update(JSON.stringify(payload)).digest("hex"),
    correlacion: randomUUID(),
  };
}

it("UC-24/25/26 · RN-MCP-02: solicita, aprueba sin reenviar en replay, rechaza y cancela por MCP", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const dni = String(randomInt(10_000_000, 89_000_000));
  const usuario = "00000000-0000-4000-8000-000000000102";
  const sesion = randomUUID();
  let conexionId: string | undefined;
  try {
    const [membresia] = await owner`
      select empresa_id from public.empresa_usuarios
      where usuario_id = ${usuario} and activo and estado = 'ACTIVA' order by empresa_id limit 1`;
    if (!membresia) throw new Error("Falta la membresía de prueba");
    const [forma] = await owner`
      select f.id from public.formas_pago f where f.empresa_id = ${membresia.empresa_id} order by f.id limit 1`;
    if (!forma) throw new Error("Falta la forma de pago de la empresa de prueba");
    const [empleado] = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, email)
      values (${dni}, 'Solicitante', 'Prueba MCP', '2020-01-01', ${forma.id}, 'pasaporte@example.invalid') returning id`;
    if (!empleado) throw new Error("No se creó el empleado de prueba");
    await owner`
      insert into public.vacaciones_saldos
        (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
      values (${empleado.id}, 2025, 21, 6, 365)`;
    await owner`insert into auth.sessions (id, user_id, aal) values (${sesion}, ${usuario}, 'aal1')`;

    const db = drizzle(app);
    const actor = unUsuario({ perfil: "RRHH", id: usuario, empresaId: Number(membresia.empresa_id) });
    const gestor = new DrizzleGestionConexionesMcp(db);
    const conexion = await gestor.crearClave(actor, sesion, {
      nombre: "Prueba vacaciones MCP", integracion: "prueba",
      permisos: ["vacaciones:solicitar", "vacaciones:aprobar"],
      escritura: true, expiraEn: new Date(Date.now() + 3_600_000),
    });
    conexionId = conexion.id;
    await owner`delete from auth.sessions where id = ${sesion}`;

    const registro = new DrizzleSolicitudesVacaciones(db);
    const correo = { enviarAvisoSolicitud: vi.fn(async () => undefined) };
    const solicitar = crearSolicitarVacacionesMcp(registro, () => "2026-06-01");
    const aprobar = crearAprobarSolicitudVacacionesMcp(registro, correo);
    const rechazar = crearRechazarSolicitudVacacionesMcp(registro, correo);
    const cancelar = crearCancelarSolicitudVacacionesMcp(registro);
    const empleadoId = idDe<"Empleado">(Number(empleado.id));
    const datos = {
      // TK-71: dentro de la ventana del período 2025 y con tramo de 7 días.
      empleadoId, anioPeriodo: 2025, desde: "2026-01-04", hasta: "2026-01-10", comentario: null,
    };

    const primera = await solicitar(actor, sello(conexion.id, "vacaciones-integracion-1", datos), datos);
    expect(primera).toMatchObject({ empleadoId, dias: 7, repetida: false });
    const repetida = await solicitar(actor, sello(conexion.id, "vacaciones-integracion-1", datos), datos);
    expect(repetida).toMatchObject({ solicitudId: primera.solicitudId, repetida: true });
    expect((await owner`select count(*)::int as cantidad from public.solicitudes_vacaciones
      where empleado_id = ${empleado.id}`)[0]).toMatchObject({ cantidad: 1 });

    const solicitudId = idDe<"SolicitudVacaciones">(primera.solicitudId);
    const aprobada = await aprobar(actor, sello(conexion.id, "aprobar-integracion-1", { solicitudId }), solicitudId);
    expect(aprobada).toMatchObject({ estado: "APROBADA", repetida: false });
    expect(correo.enviarAvisoSolicitud).toHaveBeenCalledTimes(1);
    const aprobadaRepetida = await aprobar(
      actor, sello(conexion.id, "aprobar-integracion-1", { solicitudId }), solicitudId,
    );
    expect(aprobadaRepetida).toMatchObject({ estado: "APROBADA", repetida: true });
    expect(correo.enviarAvisoSolicitud).toHaveBeenCalledTimes(1);

    const segundaDatos = { ...datos, desde: "2026-02-01", hasta: "2026-02-07" };
    const segunda = await solicitar(actor, sello(conexion.id, "vacaciones-integracion-2", segundaDatos), segundaDatos);
    const segundaId = idDe<"SolicitudVacaciones">(segunda.solicitudId);
    const rechazada = await rechazar(
      actor, sello(conexion.id, "rechazar-integracion-1", { solicitudId: segunda.solicitudId, motivo: "Cobertura" }),
      segundaId, "Cobertura",
    );
    expect(rechazada).toMatchObject({ estado: "RECHAZADA", repetida: false });

    const terceraDatos = { ...datos, desde: "2026-03-01", hasta: "2026-03-07" };
    const tercera = await solicitar(actor, sello(conexion.id, "vacaciones-integracion-3", terceraDatos), terceraDatos);
    const cancelada = await cancelar(
      actor, sello(conexion.id, "cancelar-integracion-1", { solicitudId: tercera.solicitudId, comentario: null }),
      idDe<"SolicitudVacaciones">(tercera.solicitudId), null,
    );
    expect(cancelada).toMatchObject({ estado: "CANCELADA", repetida: false });
  } finally {
    try {
      await owner`
        delete from public.solicitudes_vacaciones s using public.empleados e
        where e.id = s.empleado_id and e.dni = ${dni}`;
      await owner`delete from public.vacaciones_saldos s using public.empleados e
        where e.id = s.empleado_id and e.dni = ${dni}`;
      await owner`delete from public.empleados where dni = ${dni}`;
      if (conexionId) await owner`delete from private.conexiones_mcp where id = ${conexionId}`;
      await owner`delete from auth.sessions where id = ${sesion}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
