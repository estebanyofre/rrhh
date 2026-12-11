import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { crearAprobarSolicitudVacaciones, crearCancelarSolicitudVacaciones } from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import { crearConsultarAdvertenciaCobertura } from "@/application/vacaciones/AdvertenciaCobertura";
import { crearConsultarConflictosCobertura } from "@/application/vacaciones/GestionarGruposCobertura";
import { DrizzleSolicitudesVacaciones } from "@/infrastructure/persistence/drizzle/DrizzleSolicitudesVacaciones";
import { DrizzleGruposCobertura } from "@/infrastructure/persistence/drizzle/DrizzleGruposCobertura";
import { idDe, type EmpresaId } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

const RRHH = "00000000-0000-4000-8000-000000000102";

const horarioLv = JSON.stringify({
  vigenteDesde: "2026-01-01", semanasCiclo: 1,
  reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
    diaSemana, semanaCiclo: 1,
    tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }],
  })),
  reglasMensuales: [], excepciones: [],
});

/**
 * M3.1 · RN-VAC-15/16 y RN-VAC-11 con base real: dos aprobaciones simultáneas
 * sobre el mismo grupo se serializan con FOR UPDATE (la segunda ve la primera
 * ya aprobada), la cancelación libera la cobertura y cambiar la composición
 * informa conflictos preexistentes sin modificar solicitudes aprobadas.
 */
it("cobertura de vacaciones: serializa aprobaciones, libera al cancelar y informa conflictos", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  // Dos conexiones de aplicación separadas: dos transacciones simultáneas.
  const app1 = postgres(appUrl, { max: 1, prepare: false });
  const app2 = postgres(appUrl, { max: 1, prepare: false });
  const codigo = `T31-${randomUUID().slice(0, 8)}`;
  const drizzle1 = new DrizzleSolicitudesVacaciones(drizzle(app1));
  const drizzle2 = new DrizzleSolicitudesVacaciones(drizzle(app2));
  const grupos1 = new DrizzleGruposCobertura(drizzle(app1));
  const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
  const empresa = idDe<"Empresa">(0);
  let dniA = "", dniB = "";

  try {
    // Limpieza de corridas anteriores de este test (los datos persisten entre
    // corridas: el fallo de un assert no revierte la base).
    await owner`delete from public.solicitudes_vacaciones
      where empleado_id in (select id from public.empleados where apellido = 'Gomero' and nombres in ('Uno', 'Dos'))`;
    await owner`delete from public.vacaciones_saldos
      where empleado_id in (select id from public.empleados where apellido = 'Gomero' and nombres in ('Uno', 'Dos'))`;
    await owner`delete from public.empleados where apellido = 'Gomero' and nombres in ('Uno', 'Dos')`;
    await owner`delete from public.grupos_vacacionales where nombre like 'T31-%'`;

    const [datosEmpresa] = await owner`select id from public.empresas order by id limit 1`;
    const [forma] = await owner`select id from public.formas_pago order by id limit 1`;
    if (!datosEmpresa || !forma) throw new Error("Faltan los datos locales");
    const empresaId: EmpresaId = idDe<"Empresa">(Number(datosEmpresa.id));

    // Escala de antigüedad que cubra a los empleados de prueba (art. 150 LCT).
    await owner`
      delete from public.escalas_antiguedad where empresa_id = ${empresaId}`;
    await owner`
      insert into public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
      values (${empresaId}, 0, 4, 14), (${empresaId}, 5, 9, 21), (${empresaId}, 10, null, 28)`;

    // Dos gomeros de prueba, con horario L-V (para las jornadas programadas).
    dniA = String(randomUUID()).slice(0, 8).replace(/\D/g, "").padStart(8, "1");
    dniB = String(randomUUID()).slice(0, 8).replace(/\D/g, "").padStart(8, "2");
    const [empleadoA] = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${dniA}, 'Uno', 'Gomero', '2020-01-01', ${forma.id}) returning id`;
    const [empleadoB] = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${dniB}, 'Dos', 'Gomero', '2020-01-01', ${forma.id}) returning id`;
    if (!empleadoA || !empleadoB) throw new Error("No se crearon los empleados de prueba");
    const idA = Number(empleadoA.id);
    const idB = Number(empleadoB.id);
    const empA = idDe<"Empleado">(idA);
    const empB = idDe<"Empleado">(idB);

    // Horario L-V 09:00–17:00 con pausa (420 min por día hábil) para ambos.
    await app1.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${RRHH}, true)`;
      for (const empleado of [Number(empleadoA.id), Number(empleadoB.id)]) {
        const [res] = await tx`select private.guardar_horario_empleado(${empleado}::bigint,
          ${horarioLv}::text::jsonb) as error`;
        if (res?.error) throw new Error(`horario: ${res.error}`);
      }
    });

    // Saldo del período 2026 (ingreso 2020 → 6 años → 21 días corridos).
    await app1.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${RRHH}, true)`;
      const [res] = await tx`select private.calcular_saldos_vacaciones(2026) as error`;
      if (res?.error) throw new Error(`calcular saldos: ${res.error}`);
    });

    // UC-44 · RN-VAC-13: el grupo de los gomeros, cobertura mínima 1.
    await app1.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${RRHH}, true)`;
      const [res] = await tx`select private.guardar_grupo_vacacional(${empresaId}, null::bigint,
        ${codigo}::text, 1::smallint, true, array[${idA}, ${idB}]::bigint[]) as error`;
      if (res?.error) throw new Error(`guardar grupo: ${res.error}`);
    });
    const [grupo] = await owner`
      select id from public.grupos_vacacionales
      where empresa_id = ${empresaId} and nombre = ${codigo}`;
    if (!grupo) throw new Error("No se creó el grupo de prueba");
    const grupoId = Number(grupo.id);

    // Dos solicitudes SOLICITADAS de los mismos días hábiles (11 a 15/01/2027).
    const [solicitudA] = await owner`
      insert into public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias)
      values (${idA}, 2026, '2027-01-11', '2027-01-15', 5) returning id`;
    const [solicitudB] = await owner`
      insert into public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias)
      values (${idB}, 2026, '2027-01-11', '2027-01-15', 5) returning id`;
    if (!solicitudA || !solicitudB) throw new Error("No se crearon las solicitudes de prueba");
    const solicitudIdA = idDe<"SolicitudVacaciones">(Number(solicitudA.id));
    const solicitudIdB = idDe<"SolicitudVacaciones">(Number(solicitudB.id));

    // RN-VAC-15: dos aprobaciones simultáneas se serializan por grupo con
    // FOR UPDATE; ambas se aprueban (la advertencia nunca bloquea) y la
    // segunda ve a la primera ya aprobada: "quedarían 0 de 1 disponibles".
    const aprobar = (drizzle: DrizzleSolicitudesVacaciones, solicitud: typeof solicitudIdA) =>
      crearAprobarSolicitudVacaciones({
        aprobarConCobertura: (actor, id, evaluar) => drizzle.aprobarConCobertura(actor, id, evaluar),
      })(rrhh, solicitud);

    const [resultadoA, resultadoB] = await Promise.all([
      aprobar(drizzle1, solicitudIdA),
      aprobar(drizzle2, solicitudIdB),
    ]);

    const [estado] = await owner`
      select
        (select estado::text from public.solicitudes_vacaciones where id = ${Number(solicitudA.id)}) as a,
        (select estado::text from public.solicitudes_vacaciones where id = ${Number(solicitudB.id)}) as b`;
    expect(estado?.a).toBe("APROBADA");
    expect(estado?.b).toBe("APROBADA");

    const advertencias = [resultadoA, resultadoB];
    expect(advertencias.filter((t) => t?.includes("quedarían 0 de 1 disponibles"))).toHaveLength(1);

    // RN-VAC-11: cancelar la aprobada libera su lugar; el preview de cobertura
    // del otro integrante deja de advertir.
    await crearCancelarSolicitudVacaciones({
      cancelar: (actor, solicitud, comentario) => drizzle1.cancelar(actor, solicitud, comentario),
    })(rrhh, solicitudIdA, null);
    const preview = await crearConsultarAdvertenciaCobertura({
      consultarAdvertencia: (actor, empleadoId, desde, hasta) =>
        drizzle1.consultarAdvertencia(actor, empleadoId, desde, hasta),
    })(rrhh, empB, "2027-01-11", "2027-01-15");
    expect(preview).toBeNull();

    // RN-VAC-16: cambiar la cobertura mínima a 2 informa los conflictos
    // preexistentes con la aprobada vigente, sin modificarla.
    await app1.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${RRHH}, true)`;
      const [res] = await tx`select private.guardar_grupo_vacacional(${empresaId}, ${grupoId}::bigint,
        ${codigo}::text, 2::smallint, true, array[${idA}, ${idB}]::bigint[]) as error`;
      if (res?.error) throw new Error(`editar grupo: ${res.error}`);
    });

    const conflictos = await crearConsultarConflictosCobertura(grupos1)(rrhh, empresaId, "2027-01-11", "2027-01-15");
    expect(conflictos).toHaveLength(1);
    expect(conflictos[0]?.grupo).toBe(codigo);
    expect(conflictos[0]?.disponiblesMinimos).toBe(1);
    expect(conflictos[0]?.fechasBajoMinimo).toEqual([
      "2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15",
    ]);
    const [todavia] = await owner`
      select estado::text from public.solicitudes_vacaciones where id = ${Number(solicitudB.id)}`;
    expect(todavia?.estado).toBe("APROBADA");
  } finally {
    // Sin rastro: la aprobada de prueba ensuciaría el calendario y otros
    // tests de integración (mismos empleados, misma empresa demo).
    try {
      await owner`delete from public.solicitudes_vacaciones
        where empleado_id in (select id from public.empleados where apellido = 'Gomero' and nombres in ('Uno', 'Dos'))`;
      await owner`delete from public.vacaciones_saldos
        where empleado_id in (select id from public.empleados where apellido = 'Gomero' and nombres in ('Uno', 'Dos'))`;
      await owner`delete from public.empleados where apellido = 'Gomero' and nombres in ('Uno', 'Dos')`;
      await owner`delete from public.grupos_vacacionales where nombre like 'T31-%'`;
    } catch { /* la limpieza no interrumpe el resultado */ }
    await owner.end();
    await app1.end();
    await app2.end();
  }
});
