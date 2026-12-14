import { createHash, randomInt, randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import {
  crearAnularSancionMcp, crearPrepararAnulacionSancionMcp,
  crearPrepararRegistroSancionMcp, crearRegistrarSancionMcp,
} from "@/application/disciplina/GestionarSancionesMcp";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import {
  crearConfirmarConfirmacionMcp, crearListarConfirmacionesMcp,
} from "@/application/shared/GestionarConfirmacionesMcp";
import {
  crearPrepararBajaEmpleadoMcp, crearRegistrarBajaEmpleadoMcp,
} from "@/application/personal/RegistrarBajaEmpleado";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleGestionConexionesMcp } from "@/infrastructure/persistence/drizzle/DrizzleGestionConexionesMcp";
import { crearJustificarFaltaMcp } from "@/application/disciplina/JustificarFalta";
import {
  crearEjecutarConfirmacionFeriadoMcp, crearPrepararConfirmacionFeriadoMcp,
} from "@/application/liquidacion/CalendarioFeriados";
import { DrizzleCalendarioFeriados } from "@/infrastructure/persistence/drizzle/DrizzleCalendarioFeriados";
import { DrizzleJustificacionFalta } from "@/infrastructure/persistence/drizzle/DrizzleJustificacionFalta";
import { DrizzleRegistroEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleRegistroEmpleados";
import { DrizzleRegistroSanciones } from "@/infrastructure/persistence/drizzle/DrizzleRegistroSanciones";
import { unUsuario } from "@/testing/usuario";

function sello(conexionId: string, clave: string, payload: unknown): SelloEscrituraMcp {
  return {
    conexionId,
    claveIdempotencia: clave,
    huellaPayload: createHash("sha256").update(JSON.stringify(payload)).digest("hex"),
    correlacion: randomUUID(),
  };
}

it("UC-08/20/21 · RN-MCP-03: prepara, aprueba en web y ejecuta baja y sanciones una sola vez", async () => {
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
      select id from public.formas_pago where empresa_id = ${membresia.empresa_id} order by id limit 1`;
    const [nivel] = await owner`
      select id from public.niveles_sancion where empresa_id = ${membresia.empresa_id} and activo order by id limit 1`;
    if (!forma || !nivel) throw new Error("Faltan datos locales de la empresa de prueba");
    const [empleado] = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${dni}, 'Confirmable', 'Prueba MCP', '2020-01-01', ${forma.id}) returning id`;
    if (!empleado) throw new Error("No se creó el empleado de prueba");
    const [tipoSinCertificado] = await owner`
      select id from public.tipos_falta where empresa_id = ${membresia.empresa_id}
        and not exige_certificado order by id limit 1`;
    if (!tipoSinCertificado) throw new Error("Falta un tipo de falta sin certificado");
    const [calendario] = await owner`
      insert into public.calendario_empresa (empresa_id, fecha, nombre, tipo)
      values (${membresia.empresa_id}, '2099-04-04', 'Feriado confirmable MCP', 'FERIADO_NACIONAL') returning id`;
    const [falta] = await owner`
      insert into public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
      values (${empleado.id}, ${tipoSinCertificado.id}, '2026-12-01', '2026-12-01', false, false) returning id`;
    if (!tipoSinCertificado || !calendario || !falta) throw new Error("Faltan fixtures de feriado o falta");
    await owner`insert into auth.sessions (id, user_id, aal) values (${sesion}, ${usuario}, 'aal1')`;

    const db = drizzle(app);
    const actor = unUsuario({ perfil: "RRHH", id: usuario, empresaId: Number(membresia.empresa_id) });
    const empleadoId = idDe<"Empleado">(Number(empleado.id));
    const gestor = new DrizzleGestionConexionesMcp(db);
    const conexion = await gestor.crearClave(actor, sesion, {
      nombre: "Prueba confirmaciones", integracion: "prueba",
      permisos: ["personal:escribir", "sanciones:registrar", "sanciones:anular", "feriados:administrar", "faltas:justificar"],
      escritura: true, expiraEn: new Date(Date.now() + 3_600_000),
    });
    conexionId = conexion.id;
    await owner`delete from auth.sessions where id = ${sesion}`;

    const listar = crearListarConfirmacionesMcp(gestor);
    const confirmar = crearConfirmarConfirmacionMcp(gestor);
    const sanciones = new DrizzleRegistroSanciones(db);
    const datosSancion = {
      empleadoId,
      nivelId: idDe<"NivelSancion">(Number(nivel.id)),
      fechaHecho: "2020-01-02",
      fechaAplicacion: "2020-01-03",
      titulo: "Llegada tarde",
      descripcion: null,
    };
    const selloSancion = sello(conexion.id, "sancion-integracion-1", datosSancion);
    const preparadaSancion = await crearPrepararRegistroSancionMcp(sanciones)(actor, selloSancion, datosSancion);
    expect(preparadaSancion.repetida).toBe(false);
    expect(preparadaSancion.resumen).toMatchObject({ nombreCompleto: "Confirmable Prueba MCP" });
    expect(await listar(actor)).toMatchObject([{
      id: preparadaSancion.confirmacionId, operacion: "registrar_sancion", estado: "PENDIENTE",
    }]);
    await expect(
      crearRegistrarSancionMcp(sanciones)(actor, selloSancion, preparadaSancion.confirmacionId, datosSancion),
    ).rejects.toMatchObject({ codigo: "MCP-CONFIRMACION-INVALIDA" });

    await confirmar(actor, preparadaSancion.confirmacionId);
    const registrada = await crearRegistrarSancionMcp(sanciones)(
      actor, selloSancion, preparadaSancion.confirmacionId, datosSancion,
    );
    expect(registrada).toMatchObject({ empleadoId, repetida: false });
    const registradaRepetida = await crearRegistrarSancionMcp(sanciones)(
      actor, selloSancion, preparadaSancion.confirmacionId, datosSancion,
    );
    expect(registradaRepetida).toEqual({ ...registrada, repetida: true });

    const sancionId = idDe<"Sancion">(registrada.sancionId);
    const selloAnulacion = sello(conexion.id, "anular-integracion-1", { sancionId, motivo: "Sin efecto" });
    const preparadaAnulacion = await crearPrepararAnulacionSancionMcp(sanciones)(
      actor, selloAnulacion, sancionId, "Sin efecto",
    );
    await confirmar(actor, preparadaAnulacion.confirmacionId);
    const anulada = await crearAnularSancionMcp(sanciones)(
      actor, selloAnulacion, preparadaAnulacion.confirmacionId, sancionId, "Sin efecto",
    );
    expect(anulada).toMatchObject({ sancionId: registrada.sancionId, estado: "ANULADA", repetida: false });

    const justificacion = crearJustificarFaltaMcp(new DrizzleJustificacionFalta(db, {
      subir: async () => { throw new Error("MCP no sube archivos"); },
      borrar: async () => undefined,
    }));
    const faltaId = idDe<"Falta">(Number(falta.id));
    const selloJustificacion = sello(conexion.id, "justificar-integracion-1", {
      faltaId: Number(falta.id), texto: "Consulta médica",
    });
    const justificada = await justificacion(actor, selloJustificacion, faltaId, "Consulta médica");
    expect(justificada).toMatchObject({ faltaId, estado: "PENDIENTE_REVISION", repetida: false });
    expect(await justificacion(actor, selloJustificacion, faltaId, "Consulta médica"))
      .toMatchObject({ faltaId, repetida: true });

    const datosFeriado = {
      empleadoId,
      calendarioId: Number(calendario.id),
      tramos: [{ desde: 480, hasta: 720 }],
      motivo: "Trabajó el feriado",
    };
    const selloFeriado = sello(conexion.id, "feriado-integracion-1", datosFeriado);
    const registroCalendario = new DrizzleCalendarioFeriados(db);
    const preparadaFeriado = await crearPrepararConfirmacionFeriadoMcp(registroCalendario)(
      actor, selloFeriado, datosFeriado,
    );
    expect(preparadaFeriado.resumen).toMatchObject({ nombre: "Feriado confirmable MCP" });
    await confirmar(actor, preparadaFeriado.confirmacionId);
    const confirmadaFeriado = await crearEjecutarConfirmacionFeriadoMcp(registroCalendario)(
      actor, selloFeriado, preparadaFeriado.confirmacionId, datosFeriado,
    );
    expect(confirmadaFeriado).toMatchObject({
      empleadoId, calendarioId: Number(calendario.id), estado: "CONFIRMADA_CON_TRABAJO", repetida: false,
    });

    const datosBaja = { fechaEgreso: "2026-12-31", motivo: "Fin de contrato de prueba" };
    const selloBaja = sello(conexion.id, "baja-integracion-1", { empleadoId, ...datosBaja });
    const preparadaBaja = await crearPrepararBajaEmpleadoMcp(new DrizzleRegistroEmpleados(db))(
      actor, selloBaja, empleadoId, datosBaja.fechaEgreso, datosBaja.motivo,
    );
    await confirmar(actor, preparadaBaja.confirmacionId);
    const baja = await crearRegistrarBajaEmpleadoMcp(new DrizzleRegistroEmpleados(db))(
      actor, selloBaja, preparadaBaja.confirmacionId, empleadoId, datosBaja.fechaEgreso, datosBaja.motivo,
    );
    expect(baja).toEqual({ empleadoId, repetida: false });
  } finally {
    try {
      await owner`delete from public.sanciones s using public.empleados e
        where e.id = s.empleado_id and e.dni = ${dni}`;
      await owner`delete from public.faltas f using public.empleados e
        where e.id = f.empleado_id and e.dni = ${dni}`;
      await owner`delete from public.calendario_empresa where nombre = 'Feriado confirmable MCP'`;
      await owner`delete from public.empleados where dni = ${dni}`;
      if (conexionId) await owner`delete from private.conexiones_mcp where id = ${conexionId}`;
      await owner`delete from auth.sessions where id = ${sesion}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
