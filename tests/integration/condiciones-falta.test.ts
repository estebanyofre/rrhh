import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, expect, it } from "vitest";
import { crearGenerarPlanilla } from "@/application/liquidacion/GenerarPlanilla";
import { crearTransicionarPlanilla } from "@/application/liquidacion/TransicionarPlanilla";
import { crearConfirmarPagoPlanilla } from "@/application/liquidacion/ConfirmarPagoPlanilla";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleCatalogosDisciplina } from "@/infrastructure/persistence/drizzle/DrizzleCatalogosDisciplina";
import { DrizzleGeneracionPlanilla } from "@/infrastructure/persistence/drizzle/DrizzleGeneracionPlanilla";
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
const catalogos = new DrizzleCatalogosDisciplina(dbApp);
const admin = unUsuario({ perfil: "ADMIN", id: "00000000-0000-4000-8000-000000000101" });
const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
const finanzas = unUsuario({ perfil: "FINANZAS", id: "00000000-0000-4000-8000-000000000103" });

beforeAll(async () => {
  const [sesion] = await app`SELECT current_user AS rol`;
  expect(sesion).toMatchObject({ rol: "rrhh_app" });
});
afterAll(async () => {
  await Promise.all([conexion.end(), app.end()]);
});

interface Escenario {
  readonly nombreEmpresa: string;
  readonly empresaId: string;
  readonly dni: string;
  readonly tipoId: string;
  readonly nivelId: string;
}

type CatalogosDeEmpresa = {
  faltas: Array<{ id: string; codigo: string; nombre: string; descuenta: boolean; certificado: boolean; activo: boolean }>;
  niveles: Array<{ id: string; codigo: string; nombre: string; peso: number; meses: number; activo: boolean }>;
};

// La consulta de la pantalla resuelve la empresa única; en la base de pruebas
// conviven la demo y las de cada test, así que acá se recarga por empresa
// contra la misma función SQL que usa la persistencia.
async function consultarDe(empresaId: string, actor: { readonly id: string }): Promise<CatalogosDeEmpresa | null> {
  return app.begin(async (tx) => {
    await tx`select set_config('app.usuario_id', ${actor.id}, true)`;
    const [fila] = await tx`select private.consultar_catalogos_disciplina(${empresaId}::bigint) as catalogos`;
    return (fila?.catalogos ?? null) as CatalogosDeEmpresa | null;
  });
}

async function crearEmpresa(): Promise<Escenario> {
  const dni = String(randomInt(10_000_000, 89_000_000));
  const nombreEmpresa = `M1.2 condiciones ${dni}`;
  return db.transaction(async (tx) => {
    const [empresa] = await tx.execute(sql`insert into public.empresas (nombre) values (${nombreEmpresa}) returning id`);
    if (!empresa) throw new Error("No se creó la empresa.");
    const [tipo] = await tx.execute(sql`
      select id from public.tipos_falta where empresa_id = ${empresa.id} and codigo = 'ENFERMEDAD'
    `);
    const [nivel] = await tx.execute(sql`
      select id from public.niveles_sancion where empresa_id = ${empresa.id} and codigo = 'LEVE'
    `);
    if (!tipo || !nivel) throw new Error("Faltan los catálogos iniciales de la empresa.");
    return { nombreEmpresa, empresaId: String(empresa.id), dni, tipoId: String(tipo.id), nivelId: String(nivel.id) };
  });
}

async function limpiarEmpresa(nombreEmpresa: string, dni: string) {
  await conexion.begin(async (tx) => {
    const [empresa] = await tx`select id from public.empresas where nombre = ${nombreEmpresa}`;
    if (!empresa) return;
    // Una planilla pagada es inmutable incluso para el dueño (RN-LIQ-25):
    // el cleanup la devuelve brevemente a borrador para poder borrarla.
    await tx`alter table public.planillas disable trigger proteger_planilla_pagada`;
    await tx`
      update public.planillas set estado = 'BORRADOR', pagada_en = null
      where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})
    `;
    await tx`alter table public.planillas enable trigger proteger_planilla_pagada`;
    await tx`delete from public.planillas where periodo_id in (select id from public.periodos_liquidacion where empresa_id = ${empresa.id})`;
    await tx`delete from public.periodos_liquidacion where empresa_id = ${empresa.id}`;
    await tx`delete from public.sanciones where empleado_id in (select id from public.empleados where dni = ${dni})`;
    await tx`delete from public.faltas where empleado_id in (select id from public.empleados where dni = ${dni})`;
    await tx`delete from public.certificados_entregados where empleado_id in (select id from public.empleados where dni = ${dni})`;
    await tx`delete from public.vinculos_empleado where empleado_id in (select id from public.empleados where dni = ${dni})`;
    await tx`delete from public.pagos_servicio_independiente where empresa_id = ${empresa.id}`;
    await tx`delete from public.validaciones_servicio_independiente where empleado_id in (select id from public.empleados where dni = ${dni})`;
    await tx`delete from public.solicitudes_licencia where empleado_id in (select id from public.empleados where dni = ${dni})`;
    await tx`delete from public.empleados where dni = ${dni}`;
    await tx`delete from public.empleado_unidad_negocio where empleado_id in (select id from public.empleados where dni = ${dni})`;
    await tx`delete from public.unidades_negocio where empresa_id = ${empresa.id}`;
    await tx`delete from public.categorias where empresa_id = ${empresa.id}`;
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
}

it("UC-16 · RN-FAL-04/05: las cuatro combinaciones de indicadores se guardan y recargan (RRHH y Admin)", async () => {
  const escenario = await crearEmpresa();
  try {
    for (const descuenta of [true, false]) {
      for (const certificado of [true, false]) {
        await catalogos.editar(rrhh, escenario.tipoId, {
          tipo: "falta", nombre: "Enfermedad", activo: true, descuenta, certificado,
        });
        const actual = await consultarDe(escenario.empresaId, rrhh);
        expect(actual?.faltas.find((fila) => fila.id === escenario.tipoId)).toMatchObject({
          codigo: "ENFERMEDAD", nombre: "Enfermedad", activo: true, descuenta, certificado,
        });
      }
    }

    await catalogos.editar(admin, escenario.tipoId, {
      tipo: "falta", nombre: "Enfermedad certificada", activo: false, descuenta: false, certificado: true,
    });
    const vistoPorAdmin = await consultarDe(escenario.empresaId, admin);
    expect(vistoPorAdmin?.faltas.find((fila) => fila.id === escenario.tipoId)).toMatchObject({
      nombre: "Enfermedad certificada", activo: false, descuenta: false, certificado: true,
    });
  } finally {
    await limpiarEmpresa(escenario.nombreEmpresa, escenario.dni);
  }
});

it("UC-16 · RN-SAN-08: el nivel guarda nombre, estado, peso y vigencia; uno en uso no se borra", async () => {
  const escenario = await crearEmpresa();
  try {
    await catalogos.editar(rrhh, escenario.nivelId, {
      tipo: "nivel", nombre: "Leve ajustada", activo: false, peso: 9, meses: 3,
    });
    let actual = await consultarDe(escenario.empresaId, rrhh);
    expect(actual?.niveles.find((fila) => fila.id === escenario.nivelId)).toMatchObject({
      codigo: "LEVE", nombre: "Leve ajustada", activo: false, peso: 9, meses: 3,
    });

    const [empleado] = await db.execute(sql`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      select ${escenario.dni}, 'Prueba', 'Nivel en uso', '2026-01-01', id
      from public.formas_pago
      where empresa_id = (select id from public.empresas where nombre = ${escenario.nombreEmpresa}) limit 1
      returning id
    `);
    if (!empleado) throw new Error("No se creó el empleado de la sanción.");
    await db.execute(sql`
      insert into public.sanciones (empleado_id, nivel_sancion_id, fecha_hecho, fecha_aplicacion, titulo, vencimiento_en, impuesta_por)
      values (${empleado.id}, ${escenario.nivelId}::bigint, '2026-01-05', '2026-01-05', 'Prueba nivel en uso', '2026-07-01',
        '00000000-0000-4000-8000-000000000102')
    `);

    await expect(db.execute(sql`delete from public.niveles_sancion where id = ${escenario.nivelId}::bigint`))
      .rejects.toMatchObject({ cause: { code: "23503" } });

    actual = await consultarDe(escenario.empresaId, rrhh);
    expect(actual?.niveles.find((fila) => fila.id === escenario.nivelId)).toMatchObject({
      nombre: "Leve ajustada", activo: false, peso: 9, meses: 3,
    });

    await catalogos.editar(rrhh, escenario.nivelId, {
      tipo: "nivel", nombre: "Leve ajustada", activo: true, peso: 9, meses: 3,
    });
    actual = await consultarDe(escenario.empresaId, rrhh);
    expect(actual?.niveles.find((fila) => fila.id === escenario.nivelId)).toMatchObject({ activo: true });
  } finally {
    await limpiarEmpresa(escenario.nombreEmpresa, escenario.dni);
  }
});

it("RN-FAL-04 · RN-LIQ-25: la planilla PAGADA conserva su descuento tras cambiar el tipo de falta", async () => {
  const escenario = await crearEmpresa();
  try {
    const { empleadoId, periodoId } = await db.transaction(async (tx) => {
      const [empresa] = await tx.execute(sql`
        select id from public.empresas where nombre = ${escenario.nombreEmpresa}
      `);
      if (!empresa) throw new Error("No se encontró la empresa del escenario.");
      const [unidad] = await tx.execute(sql`
        insert into public.unidades_negocio (empresa_id, codigo, nombre)
        values (${empresa.id}, 'M12', 'Unidad M1.2') returning id
      `);
      const [categoria] = await tx.execute(sql`
        insert into public.categorias (empresa_id, codigo, nombre, modalidad)
        values (${empresa.id}, 'M12', 'Mensual', 'MENSUAL') returning id
      `);
      if (!empresa || !unidad || !categoria) throw new Error("No se creó la estructura de la planilla.");
      await tx.execute(sql`
        insert into public.categoria_precios (categoria_id, importe, vigente_desde)
        values (${categoria.id}, 3000, '2050-04-01')
      `);
      const [empleado] = await tx.execute(sql`
        insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, cuit_cuil, alias_bancario)
        select ${escenario.dni}, 'Prueba', 'M1.2', '2050-04-01', f.id, ${`20${escenario.dni}2`}, 'prueba.m12'
        from public.formas_pago f where empresa_id = ${empresa.id} and porcentaje_rd = 100 returning id
      `);
      if (!empleado) throw new Error("No se creó el empleado de la planilla.");
      await tx.execute(sql`
        insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
        values (${empleado.id}, ${unidad.id}, '2020-01-01')
      `);
      await tx.execute(sql`
        insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
        values (${empleado.id}, ${categoria.id}, '2050-04-01')
      `);
      const [periodo] = await tx.execute(sql`
        insert into public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
        values (${empresa.id}, 2050, 4, '2050-04-01', '2050-04-30') returning id
      `);
      if (!periodo) throw new Error("No se creó el período de la planilla.");
      await tx.execute(sql`
        update public.tipos_falta set descuenta_sueldo = true, exige_certificado = false
        where id = ${escenario.tipoId}::bigint
      `);
      return { empleadoId: Number(empleado.id), periodoId: Number(periodo.id) };
    });

    // La falta se registra con el tipo ya en descuenta=true y copia sus
    // condiciones vigentes en ese momento (RN-FAL-04), como hace registrar_falta.
    await db.execute(sql`
      insert into public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
      select ${empleadoId}, id, '2050-04-10', '2050-04-10', descuenta_sueldo, exige_certificado
      from public.tipos_falta where id = ${escenario.tipoId}::bigint
    `);

    const registro = new DrizzleGeneracionPlanilla(dbApp);
    const generar = crearGenerarPlanilla(registro);
    const transicionar = crearTransicionarPlanilla(registro);
    const confirmarPago = crearConfirmarPagoPlanilla(registro);
    const periodo = idDe<"PeriodoLiquidacion">(periodoId);

    await generar(rrhh, periodo);
    const [borrador] = await registro.consultar(rrhh, periodo);
    expect(borrador).toMatchObject({ estado: "BORRADOR", neto: 2900, lineas: [{ faltas: 100 }] });

    await transicionar(rrhh, periodo, "ENVIAR");
    await confirmarPago(finanzas, periodo, "2050-05-05");
    const [pagada] = await registro.consultar(rrhh, periodo);
    if (!pagada) throw new Error("No se obtuvo la planilla pagada.");
    expect(pagada).toMatchObject({ estado: "PAGADA" });
    const resumenDe = (vista: typeof pagada) => ({
      estado: vista.estado, neto: vista.neto, netoRd: vista.netoRd,
      monotributo: vista.monotributo, lineas: vista.lineas,
    });
    const antesDelCambio = resumenDe(pagada);

    await catalogos.editar(rrhh, escenario.tipoId, {
      tipo: "falta", nombre: "Enfermedad", activo: true, descuenta: false, certificado: true,
    });

    const [pagadaTrasCambio] = await registro.consultar(rrhh, periodo);
    if (!pagadaTrasCambio) throw new Error("No se obtuvo la planilla tras el cambio del tipo.");
    expect(resumenDe(pagadaTrasCambio)).toEqual(antesDelCambio);
    expect(pagadaTrasCambio).toMatchObject({ estado: "PAGADA", neto: 2900, lineas: [{ faltas: 100 }] });
  } finally {
    await limpiarEmpresa(escenario.nombreEmpresa, escenario.dni);
  }
});
