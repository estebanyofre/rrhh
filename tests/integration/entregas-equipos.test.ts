import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, expect, it } from "vitest";
import {
  crearGuardarArticulo, crearMoverStock, crearRegistrarDeposito, crearRegistrarDevolucion, crearRegistrarEntrega,
} from "@/application/entregas/GestionarEntregas";
import { DrizzleEntregas } from "@/infrastructure/persistence/drizzle/DrizzleEntregas";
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
const registro = new DrizzleEntregas(dbApp);
const lector = new DrizzleEntregas(dbApp);
const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
const finanzas = unUsuario({ perfil: "FINANZAS", id: "00000000-0000-4000-8000-000000000103" });
const empleadoUsuario = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });

const sufijo = String(randomInt(100000, 999999));
let empleadoId = 0;

afterAll(async () => {
  await db.execute(sql`update public.empleados set usuario_id = null where usuario_id = ${empleadoUsuario.id}`);
  await db.execute(sql`
    delete from public.stock_movimientos where entrega_linea_id in (
      select l.id from public.entrega_lineas l join public.entregas e on e.id = l.entrega_id where e.empleado_id = ${empleadoId}::bigint)`);
  await db.execute(sql`
    delete from public.devoluciones where entrega_linea_id in (
      select l.id from public.entrega_lineas l join public.entregas e on e.id = l.entrega_id where e.empleado_id = ${empleadoId}::bigint)`);
  await db.execute(sql`delete from public.entrega_lineas where entrega_id in (select id from public.entregas where empleado_id = ${empleadoId}::bigint)`);
  await db.execute(sql`delete from public.entregas where empleado_id = ${empleadoId}::bigint`);
  await db.execute(sql`delete from public.empleados where id = ${empleadoId}::bigint`);
  await Promise.all([conexion.end(), app.end()]);
});

it("UC-47/48/49/50/51: entrega descuenta solo su depósito, reintentar no duplica y la devolución reingresa", async () => {
  await db.execute(sql`update public.empleados set usuario_id = null where usuario_id = ${empleadoUsuario.id}`);
  const dni = String(randomInt(10_000_000, 89_000_000));
  const [filaEmpleado] = await db.execute<{ id: string }>(sql`
    insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
    select ${dni}, 'Integración', 'Entregas TK19', '2020-01-01',
      (select id from public.formas_pago order by id limit 1), ${empleadoUsuario.id}
    returning id::text as id`);
  if (!filaEmpleado) throw new Error("No se creó el empleado de prueba.");
  empleadoId = Number(filaEmpleado.id);
  const empleado = idDe<"Empleado">(empleadoId);

  await crearRegistrarDeposito(registro)(rrhh, { codigo: `CEN${sufijo}`, nombre: "Central TK19" });
  await crearRegistrarDeposito(registro)(rrhh, { codigo: `TAL${sufijo}`, nombre: "Taller TK19" });
  await crearGuardarArticulo(registro)(rrhh, {
    codigo: `BOT${sufijo}`, nombre: "Botines TK19", unidadMedida: "PARES", seguimiento: "CANTIDAD",
    requiereDevolucion: true, renovacionMeses: 3, variantes: ["42"],
  });
  const [cen] = await db.execute<{ id: string }>(sql`select id::text as id from public.depositos where codigo = ${`CEN${sufijo}`}`);
  const [tal] = await db.execute<{ id: string }>(sql`select id::text as id from public.depositos where codigo = ${`TAL${sufijo}`}`);
  const [articulo] = await db.execute<{ id: string }>(sql`select id::text as id from public.articulos where codigo = ${`BOT${sufijo}`}`);
  const [variante] = await db.execute<{ id: string }>(sql`select id::text as id from public.articulo_variantes where articulo_id = ${articulo!.id}::bigint`);
  if (!cen || !tal || !articulo || !variante) throw new Error("Faltan datos del catálogo de prueba.");

  await crearMoverStock(registro)(rrhh, { tipo: "INGRESO", depositoId: Number(cen.id), articuloId: Number(articulo.id), varianteId: Number(variante.id), cantidad: 1, fecha: "2026-03-01" });
  await crearMoverStock(registro)(rrhh, { tipo: "INGRESO", depositoId: Number(tal.id), articuloId: Number(articulo.id), varianteId: Number(variante.id), cantidad: 3, fecha: "2026-03-01" });

  const comando = {
    empleadoId: empleado, fecha: "2026-03-10", claveIdempotencia: `int-${sufijo}`,
    lineas: [{ articuloId: Number(articulo.id), varianteId: Number(variante.id), depositoId: Number(cen.id), equipoId: null, cantidad: 1, tipo: "INICIAL" as const, motivo: null, reiniciaPlazo: false }],
  };
  const entregaId = await crearRegistrarEntrega(registro)(rrhh, comando);
  expect(entregaId).toBeGreaterThan(0);

  // RN-EQU-02: el reintento con la misma clave devuelve la misma entrega.
  await expect(crearRegistrarEntrega(registro)(rrhh, comando)).resolves.toBe(entregaId);

  const existencias = await lector.existencias(rrhh, { busqueda: "", depositoId: null, varianteCodigo: "42" });
  const saldoDe = (depositoId: string) => existencias.find(
    (e) => String(e.depositoId) === depositoId && String(e.articuloId) === articulo!.id,
  )?.cantidad;
  expect(saldoDe(cen.id)).toBe(0);
  expect(saldoDe(tal.id)).toBe(3);

  // UC-49: las opciones de la entrega traen catálogo, saldos y equipos.
  const opciones = await lector.opcionesEntrega(rrhh, empleado);
  expect(opciones?.articulos.some((a) => String(a.id) === articulo.id)).toBe(true);
  expect(opciones?.depositos.length).toBeGreaterThan(0);

  // RLS + equipos:leer: Finanzas no ve el legajo entregas aunque tenga personal:leer.
  await expect(lector.legajo(finanzas, empleado)).resolves.toBeNull();
  const propio = await lector.legajo(empleadoUsuario, empleado);
  expect(propio?.lineas).toHaveLength(1);
  expect(propio?.lineas[0]?.pendiente).toBe(1);

  // UC-50: devolver apto reingresa en el depósito de recepción.
  const lineaId = propio!.lineas[0]!.lineaId;
  await crearRegistrarDevolucion(registro)(rrhh, {
    lineaId, fecha: "2026-04-01", cantidad: 1, estado: "APTA", depositoId: Number(tal.id), motivo: null,
  });
  const trasDevolver = await lector.legajo(rrhh, empleado);
  expect(trasDevolver?.pendientes).toHaveLength(0);
  const [saldoTaller] = await db.execute<{ cantidad: number }>(sql`
    select cantidad from public.existencias where deposito_id = ${tal.id}::bigint and articulo_id = ${articulo.id}::bigint`);
  expect(saldoTaller?.cantidad).toBe(4);
});
