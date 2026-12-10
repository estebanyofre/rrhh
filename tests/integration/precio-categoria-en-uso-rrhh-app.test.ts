import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearConsultarHistorialCategoria } from "@/application/personal/ConsultarHistorialCategoria";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleRegistroCategorias } from "@/infrastructure/persistence/drizzle/DrizzleRegistroCategorias";
import { unUsuario } from "@/testing/usuario";

/**
 * M1.3 · RN-CAT-07: la consulta normal del historial como `rrhh_app` (el rol
 * de la aplicación, GRANT de 20261209170000) marca el precio referenciado
 * por una línea —incluso en borrador— y deja en false el que no se usó.
 * La fixture la crea y la limpia la conexión dueña, como en crear-categoria.
 */
it("M1.3: rrhh_app consulta el historial y ve el precio en uso verdadero solo en el referenciado", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const local = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !local(ownerUrl) || !local(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere PostgreSQL local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const prefijo = `M13APP-${randomUUID()}`;
  const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
  let empleadoId: number | undefined;
  let periodoId: number | undefined;
  try {
    const [empresa] = await owner`select id from public.empresas where nombre = 'RRHH Demo S.A.'`;
    if (!empresa) throw new Error("Falta la empresa local del seed");
    const [categoriaConLinea] = await owner`
      insert into public.categorias (empresa_id, codigo, nombre, modalidad)
      values (${empresa.id}, ${prefijo}, 'Técnico en uso', 'MENSUAL') returning id
    `;
    const [categoriaSinLinea] = await owner`
      insert into public.categorias (empresa_id, codigo, nombre, modalidad)
      values (${empresa.id}, ${`${prefijo}-LIBRE`}, 'Técnico libre', 'MENSUAL') returning id
    `;
    const [precioEnUso] = await owner`
      insert into public.categoria_precios (categoria_id, importe, vigente_desde)
      values (${categoriaConLinea!.id}, 2500.00, '2499-01-01') returning id
    `;
    await owner`
      insert into public.categoria_precios (categoria_id, importe, vigente_desde)
      values (${categoriaSinLinea!.id}, 2500.00, '2499-01-01')
    `;
    const [unidad] = await owner`
      insert into public.unidades_negocio (empresa_id, codigo, nombre)
      values (${empresa.id}, ${randomUUID().slice(0, 8)}, 'Unidad M1.3 app') returning id
    `;
    const [periodo] = await owner`
      insert into public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
      values (${empresa.id}, 2499, 1, '2499-01-01', '2499-01-31') returning id
    `;
    periodoId = Number(periodo!.id);
    const [planilla] = await owner`
      insert into public.planillas (periodo_id) values (${periodo!.id}) returning id
    `;
    const [forma] = await owner`
      select id from public.formas_pago where empresa_id = ${empresa.id} order by id limit 1
    `;
    const [empleado] = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      select g::text, 'Prueba', 'M1.3 app', '2020-01-01', ${forma!.id}
      from generate_series(92000000, 92001000) g
      where not exists (select 1 from public.empleados e where e.dni = g::text)
      order by g limit 1 returning id
    `;
    empleadoId = Number(empleado!.id);
    await owner`
      insert into public.lineas_planilla (
        planilla_id, empleado_id, legajo, nombre_completo, unidad_negocio_id, unidad_negocio_nombre,
        categoria_id, categoria_nombre, modalidad, categoria_precio_id, importe_unitario,
        forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado
      ) values (
        ${planilla!.id}, ${empleado!.id}, 'M13APP-1', 'Prueba M1.3 app',
        ${unidad!.id}, 'Unidad M1.3 app', ${categoriaConLinea!.id}, 'Técnico en uso', 'MENSUAL',
        ${precioEnUso!.id}, 2500.00, ${forma!.id}, 100, 0, 31, 31, 'BLOQUEADA'
      )
    `;

    const consultar = crearConsultarHistorialCategoria(new DrizzleRegistroCategorias(drizzle(app)));
    const historialEnUso = await consultar(actor, idDe<"Categoria">(Number(categoriaConLinea!.id)));
    expect(historialEnUso?.precios[0]).toMatchObject({ importe: "2500.00", enUso: true });
    const historialLibre = await consultar(actor, idDe<"Categoria">(Number(categoriaSinLinea!.id)));
    expect(historialLibre?.precios[0]).toMatchObject({ importe: "2500.00", enUso: false });
  } finally {
    await owner`delete from public.lineas_planilla where legajo = 'M13APP-1'`.catch(() => undefined);
    if (periodoId) {
      await owner`delete from public.planillas where periodo_id = ${periodoId}`.catch(() => undefined);
      await owner`delete from public.periodos_liquidacion where id = ${periodoId}`.catch(() => undefined);
    }
    if (empleadoId) await owner`delete from public.empleados where id = ${empleadoId}`.catch(() => undefined);
    await owner`delete from public.unidades_negocio where nombre = 'Unidad M1.3 app'`.catch(() => undefined);
    await owner`delete from public.categorias where codigo like ${`${prefijo}%`}`.catch(() => undefined);
    await Promise.all([owner.end(), app.end()]);
  }
});
