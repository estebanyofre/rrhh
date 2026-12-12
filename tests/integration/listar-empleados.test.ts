import { randomInt, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearListarEmpleados } from "@/application/personal/ListarEmpleados";
import { crearConsultarLegajo } from "@/application/personal/ConsultarLegajo";
import { DrizzleLectorEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleLectorEmpleados";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { idDe, uuidDe } from "@/domain/shared/Ids";

it("UC-13 · RN-AUT-04/08: listado, detalle e historia respetan el alcance de cada perfil", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const local = (url: string) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !local(ownerUrl) || !local(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const apellido = `Alcance-${randomUUID()}`;
  const dni = randomInt(10_000_000, 90_000_000);
  const jefe = uuidDe<"Usuario">("00000000-0000-4000-8000-000000000104");
  try {
    const sembrados = await owner.begin(async (tx) => {
      const filas = [];
      for (const [indice, codigo] of ["DEP", "VEN"].entries()) {
        const [empleado] = await tx`
          insert into public.empleados (apellido, nombres, dni, fecha_ingreso, forma_pago_default_id)
          select ${apellido}, ${codigo}, ${String(dni + indice)}, date '2020-01-01', f.id
          from public.unidades_negocio u join public.formas_pago f on f.empresa_id = u.empresa_id
          where u.codigo = ${codigo} and f.codigo = 'DEPENDENCIA_100'
          returning id, legajo, dni
        `;
        if (!empleado) throw new Error("Falta la unidad local de prueba");
        await tx`
          insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
          select ${empleado.id}, u.id, date '2020-01-01' from public.unidades_negocio u where u.codigo = ${codigo}
        `;
        const [unidad] = await tx`select id, empresa_id from public.unidades_negocio where codigo = ${codigo}`;
        if (!unidad) throw new Error("Falta la unidad de prueba");
        const [categoria] = await tx`
          insert into public.categorias (empresa_id, codigo, nombre, modalidad)
          values (${unidad.empresa_id}, ${`${apellido}-${codigo}`}, ${codigo}, 'MENSUAL') returning id
        `;
        if (!categoria) throw new Error("Falta la categoría de prueba");
        await tx`
          insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
          values (${empleado.id}, ${categoria.id}, date '2020-01-01')
        `;
        filas.push({
          id: String(empleado.id), legajo: String(empleado.legajo), dni: String(empleado.dni),
          unidadId: String(unidad.id), categoriaId: String(categoria.id),
        });
      }
      return filas;
    });
    const [visible, ajeno] = sembrados;
    if (!visible || !ajeno) throw new Error("Faltan los legajos de prueba");
    await owner`
      insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde, vigente_hasta)
      values (${visible.id}, ${ajeno.unidadId}, '2019-01-01', '2019-12-31')
    `;
    await owner`
      insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde, vigente_hasta)
      values (${visible.id}, ${ajeno.categoriaId}, '2019-01-01', '2019-12-31')
    `;
    const db = drizzle(app);
    const identidad = await new DrizzleLectorContextoUsuario(db).cargar(jefe, null);
    if (!identidad) throw new Error("Falta el jefe de unidad del seed");
    const lector = new DrizzleLectorEmpleados(db);
    const listar = crearListarEmpleados(lector);
    const consultar = crearConsultarLegajo(lector);

    for (const busqueda of [apellido.toUpperCase(), visible.dni, visible.legajo]) {
      expect(await listar(identidad.contexto, busqueda)).toEqual([
        expect.objectContaining({ id: String(visible.id), dni: visible.dni, unidad: "Depósito" }),
      ]);
    }
    expect(await listar(identidad.contexto, ajeno.dni)).toEqual([]);
    expect(await listar(identidad.contexto, apellido, {
      unidadId: visible.unidadId, categoriaId: visible.categoriaId, estado: "activo",
    })).toHaveLength(1);
    expect(await listar(identidad.contexto, apellido, { unidadId: ajeno.unidadId })).toEqual([]);
    expect(await listar(identidad.contexto, apellido, { categoriaId: ajeno.categoriaId })).toEqual([]);
    expect(await listar(identidad.contexto, apellido, { estado: "baja" })).toEqual([]);
    const opciones = await lector.opciones(identidad.contexto);
    expect(opciones.unidades).toContainEqual({ id: visible.unidadId, nombre: "Depósito" });
    expect(opciones.unidades.map(({ id }) => id)).not.toContain(ajeno.unidadId);
    expect(opciones.categorias.map(({ id }) => id)).not.toContain(ajeno.categoriaId);
    const visibleId = idDe<"Empleado">(Number(visible.id));
    const ajenoId = idDe<"Empleado">(Number(ajeno.id));
    const detalleJefe = await consultar(identidad.contexto, visibleId);
    expect(detalleJefe).toMatchObject({ dni: visible.dni, unidad: "Depósito" });
    expect(detalleJefe?.historia).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: "UNIDAD", nombre: "Depósito", desde: "2020-01-01" }),
      expect.objectContaining({ tipo: "CATEGORIA", nombre: "DEP", desde: "2020-01-01" }),
    ]));
    expect(detalleJefe?.historia).not.toContainEqual(expect.objectContaining({ nombre: "Ventas" }));
    expect(detalleJefe?.historia).not.toContainEqual(expect.objectContaining({ tipo: "CATEGORIA", nombre: "VEN" }));
    expect(await consultar(identidad.contexto, ajenoId)).toBeNull();

    for (const sufijo of ["101", "102", "103"]) {
      const usuario = uuidDe<"Usuario">(`00000000-0000-4000-8000-000000000${sufijo}`);
      const contexto = await new DrizzleLectorContextoUsuario(db).cargar(usuario, null);
      if (!contexto) throw new Error("Falta un perfil de alcance global");
      expect((await consultar(contexto.contexto, visibleId))?.historia).toContainEqual(
        expect.objectContaining({ tipo: "UNIDAD", nombre: "Ventas", desde: "2019-01-01", hasta: "2019-12-31" }),
      );
    }

    const empleadoUsuario = uuidDe<"Usuario">("00000000-0000-4000-8000-000000000105");
    await owner`update public.empleados set usuario_id = ${empleadoUsuario} where id = ${ajeno.id}`;
    const empleado = await new DrizzleLectorContextoUsuario(db).cargar(empleadoUsuario, null);
    if (!empleado) throw new Error("Falta el usuario empleado del seed");
    expect(await consultar(empleado.contexto, ajenoId)).toMatchObject({
      dni: ajeno.dni, historia: expect.arrayContaining([expect.objectContaining({ tipo: "UNIDAD", nombre: "Ventas" })]),
    });
    expect(await consultar(empleado.contexto, visibleId)).toBeNull();
    const accesoDirecto = await app.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${jefe}, true)`;
      return tx`select id::text from public.empleados where apellido = ${apellido}`;
    });
    expect([...accesoDirecto]).toEqual([{ id: String(visible.id) }]);
    await owner`update public.empleados set usuario_id = ${jefe} where id = ${ajeno.id}`;
    const [otro] = await owner`
      insert into public.empleados (apellido, nombres, dni, fecha_ingreso, forma_pago_default_id)
      select apellido, 'Otro', ${String(dni + 2)}, fecha_ingreso, forma_pago_default_id
      from public.empleados where id = ${ajeno.id} returning id
    `;
    if (!otro) throw new Error("Falta el segundo legajo fuera de alcance");
    await owner`insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
      values (${otro.id}, ${ajeno.unidadId}, '2020-01-01')`;
    expect(await consultar(identidad.contexto, ajenoId, true)).toMatchObject({
      dni: ajeno.dni,
      historia: expect.arrayContaining([
        expect.objectContaining({ tipo: "UNIDAD", nombre: "Ventas" }),
        expect.objectContaining({ tipo: "CATEGORIA", nombre: "VEN" }),
      ]),
    });
    expect(await listar(identidad.contexto, apellido, { unidadId: ajeno.unidadId }))
      .toEqual([expect.objectContaining({ id: ajeno.id })]);
    expect(await consultar(identidad.contexto, idDe<"Empleado">(Number(otro.id)))).toBeNull();
  } finally {
    try {
      await owner`delete from public.empleados where apellido = ${apellido}`;
      await owner`delete from public.categorias where codigo in (${`${apellido}-DEP`}, ${`${apellido}-VEN`})`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
