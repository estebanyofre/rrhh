import { randomInt, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearAltaEmpleado } from "@/application/personal/CrearEmpleado";
import { crearConsultarLegajo } from "@/application/personal/ConsultarLegajo";
import { crearEditarEmpleado } from "@/application/personal/EditarEmpleado";
import { crearRegistrarBajaEmpleado } from "@/application/personal/RegistrarBajaEmpleado";
import { DrizzleLectorEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleLectorEmpleados";
import { crearDesactivarUnidad } from "@/application/organizacion/DesactivarUnidad";
import { crearDesactivarCategoria } from "@/application/personal/DesactivarCategoria";
import { DrizzleRegistroCategorias } from "@/infrastructure/persistence/drizzle/DrizzleRegistroCategorias";
import { DrizzleRegistroEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleRegistroEmpleados";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/DrizzleUnitOfWork";
import { crearRepositoriosDrizzle } from "@/infrastructure/persistence/drizzle/repositorios";
import { empresaId, idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

it("UC-06/07/08 · RN-EMP-01/03/04/05/08/09/10 · RN-ORG-03 · RN-CAT-09: conserva la historia del legajo", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const codigo = `UC06-${randomUUID()}`;
  const dni = String(randomInt(10_000_000, 90_000_000));
  const otroDni = String(Number(dni) + 1);
  let idCategoria: string | undefined;
  let idUnidad: string | undefined;
  try {
    const [base] = await owner`
      select u.empresa_id, f.id as forma
      from public.unidades_negocio u join public.formas_pago f on f.empresa_id = u.empresa_id
      where u.codigo = 'DEP' and f.codigo = 'DEPENDENCIA_100'
    `;
    if (!base) throw new Error("Faltan los datos locales");
    const [categoria] = await owner`
      insert into public.categorias (empresa_id, codigo, nombre, modalidad)
      values (${base.empresa_id}, ${codigo}, 'Técnico', 'HORARIA') returning id
    `;
    if (!categoria) throw new Error("No se creó la categoría de prueba");
    idCategoria = categoria.id;
    const [unidad] = await owner`
      insert into public.unidades_negocio (empresa_id, codigo, nombre)
      values (${base.empresa_id}, ${codigo}, 'Unidad de prueba RN-ORG-03') returning id
    `;
    if (!unidad) throw new Error("No se creó la unidad de prueba");
    idUnidad = unidad.id;
    const db = drizzle(app);
    const alta = crearAltaEmpleado(new DrizzleRegistroEmpleados(db));
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const entrada = {
      empresaId: empresaId(Number(base.empresa_id)), unidadId: idDe<"UnidadNegocio">(Number(unidad.id)),
      categoriaId: idDe<"Categoria">(Number(categoria.id)), formaPagoId: idDe<"FormaPago">(Number(base.forma)),
      dni, nombres: "Ana", apellido: "Paz", fechaIngreso: "2020-12-01",
      cuitCuil: "27123456789", cbu: "0123456789012345678901",
      fechaNacimiento: "1990-04-12", calle: "San Martín", numero: "123", pisoDepartamento: "2 B",
      localidad: "Rosario", provincia: "Santa Fe", codigoPostal: "2000",
      telefono: "3415550101", email: "ana@example.invalid",
      banco: "Banco de prueba", aliasBancario: "ana.prueba", observaciones: "Alta de prueba",
    };
    const id = await alta(actor, entrada);
    const filas = await owner`
      select e.legajo, e.dni, e.cuit_cuil, e.cbu, e.fecha_nacimiento::text,
        e.calle, e.numero, e.piso_departamento, e.localidad, e.provincia, e.codigo_postal,
        e.telefono, e.email, e.banco, e.alias_bancario, e.observaciones,
        e.fecha_ingreso::text, u.unidad_negocio_id::text as unidad,
        u.vigente_desde::text as unidad_desde, c.categoria_id::text as categoria,
        c.vigente_desde::text as categoria_desde, u.vigente_hasta as unidad_hasta, c.vigente_hasta as categoria_hasta
      from public.empleados e join public.empleado_unidad_negocio u on u.empleado_id = e.id
      join public.empleado_categorias c on c.empleado_id = e.id where e.id = ${id}
    `;
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      legajo: expect.stringMatching(/^\d+$/), dni, fecha_ingreso: entrada.fechaIngreso,
      unidad: String(unidad.id), categoria: String(categoria.id), unidad_desde: entrada.fechaIngreso,
      categoria_desde: entrada.fechaIngreso, unidad_hasta: null, categoria_hasta: null,
      cuit_cuil: entrada.cuitCuil, cbu: entrada.cbu, fecha_nacimiento: entrada.fechaNacimiento,
      calle: entrada.calle, numero: entrada.numero, piso_departamento: entrada.pisoDepartamento,
      localidad: entrada.localidad, provincia: entrada.provincia, codigo_postal: entrada.codigoPostal,
      telefono: entrada.telefono, email: entrada.email, banco: entrada.banco,
      alias_bancario: entrada.aliasBancario, observaciones: entrada.observaciones,
    });
    const registro = new DrizzleRegistroEmpleados(db);
    const editar = crearEditarEmpleado(registro);
    const cambios = { nombres: "Ana María", apellido: "Paz", dni, telefono: "3415550199" };
    const jefe = unUsuario({
      perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104", unidades: [Number(unidad.id)],
    });
    await expect(editar(jefe, id, cambios))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await expect(registro.editar(jefe, id, cambios)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(await registro.datosEditables(jefe, id)).toBeNull();
    await editar(actor, id, { ...cambios, ...{ legajo: "NO-CAMBIAR", fechaIngreso: "2025-01-01", unidadId: 999 } });
    const [editado] = await owner`
      select e.legajo, e.nombres, e.telefono, e.cuit_cuil, e.fecha_ingreso::text,
        u.unidad_negocio_id::text as unidad, c.categoria_id::text as categoria,
        u.vigente_desde::text as unidad_desde, c.vigente_desde::text as categoria_desde
      from public.empleados e join public.empleado_unidad_negocio u on u.empleado_id = e.id
      join public.empleado_categorias c on c.empleado_id = e.id where e.id = ${id}
    `;
    expect(editado).toMatchObject({
      legajo: filas[0]?.legajo, nombres: cambios.nombres, telefono: cambios.telefono, cuit_cuil: entrada.cuitCuil,
      fecha_ingreso: entrada.fechaIngreso, unidad: String(unidad.id), categoria: String(categoria.id),
      unidad_desde: entrada.fechaIngreso, categoria_desde: entrada.fechaIngreso,
    });
    expect(await registro.datosEditables(actor, id)).toMatchObject({ nombres: cambios.nombres, telefono: cambios.telefono });
    // TK-49 · UC-13: el teléfono editado también se lee en el detalle del legajo (pestaña Datos).
    expect(await crearConsultarLegajo(new DrizzleLectorEmpleados(db))(actor, id))
      .toMatchObject({ telefono: cambios.telefono });
    await expect(owner`
      insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
      values (${id}, ${unidad.id}, '2020-12-02')
    `).rejects.toMatchObject({ code: "23505", constraint_name: "empleado_unidad_negocio_unica_vigente" });
    await expect(owner`
      insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
      values (${id}, ${categoria.id}, '2020-12-02')
    `).rejects.toMatchObject({ code: "23505", constraint_name: "empleado_categorias_unica_vigente" });
    for (const [campo, valor, restriccion] of [
      ["cuitCuil", "1234567890", "empleados_cuit_cuil_formato"],
      ["cuitCuil", "123456789012", "empleados_cuit_cuil_formato"],
      ["cbu", "123456789012345678901", "empleados_cbu_formato"],
    ] as const) {
      const invalido = { ...entrada, dni: otroDni, cuitCuil: undefined, [campo]: valor };
      await expect(alta(actor, invalido)).rejects.toMatchObject({ codigo: "EMP-DOCUMENTO-INVALIDO" });
      await expect(new DrizzleRegistroEmpleados(drizzle(app)).registrarConAsignaciones(actor, invalido))
        .rejects.toMatchObject({ cause: { code: "23514", constraint_name: restriccion } });
      expect(await owner`select id from public.empleados where dni = ${otroDni}`).toHaveLength(0);
    }
    await expect(alta(actor, { ...entrada, dni: otroDni, categoriaId: idDe<"Categoria">(Number.MAX_SAFE_INTEGER) }))
      .rejects.toMatchObject({ cause: { code: "23503", message: "Categoría no disponible" } });
    expect(await owner`select id from public.empleados where dni = ${otroDni}`).toHaveLength(0);
    await expect(alta(actor, entrada)).rejects.toMatchObject({ codigo: "EMP-DNI-DUPLICADO" });
    const admin = unUsuario({ perfil: "ADMIN", id: "00000000-0000-4000-8000-000000000101" });
    const desactivar = crearDesactivarUnidad(new DrizzleUnitOfWork(db, crearRepositoriosDrizzle));
    await expect(desactivar(admin, entrada.unidadId)).rejects.toMatchObject({ codigo: "ORG-UNIDAD-CON-EMPLEADOS" });
    expect(await owner`select activa from public.unidades_negocio where id = ${unidad.id}`).toEqual([{ activa: true }]);
    await expect(owner`update public.categorias set activa = false where id = ${categoria.id}`)
      .rejects.toMatchObject({ code: "23514", message: "CAT-CON-EMPLEADOS" });
    const desactivarCategoria = crearDesactivarCategoria(new DrizzleRegistroCategorias(db));
    await expect(desactivarCategoria(actor, entrada.categoriaId)).rejects.toMatchObject({ codigo: "CAT-CON-EMPLEADOS" });
    expect(await owner`select activa from public.categorias where id = ${categoria.id}`).toEqual([{ activa: true }]);
    // UC-08 · RN-EMP-08: ambas asignaciones se cierran en la fecha de egreso.
    const fechaEgreso = "2020-12-31";
    const baja = (fecha: string, usuario = actor) => app.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${usuario.id}, true)`;
      return tx`select private.registrar_baja_empleado(${id}, ${fecha}::date, 'Renuncia'::text) as error`;
    });
    const estadoBaja = async () => [...await owner`
      select e.fecha_egreso::text as egreso, u.vigente_hasta::text as unidad, c.vigente_hasta::text as categoria
      from public.empleados e
      join public.empleado_unidad_negocio u on u.empleado_id = e.id
      join public.empleado_categorias c on c.empleado_id = e.id
      where e.id = ${id}
    `];
    expect([...await baja(fechaEgreso, jefe)]).toEqual([{ error: "AUT-SIN-PERMISO" }]);
    expect([...await baja(entrada.fechaIngreso)]).toEqual([{ error: "EMP-BAJA-INVALIDA" }]);
    expect(await estadoBaja()).toEqual([{ egreso: null, unidad: null, categoria: null }]);
    await crearRegistrarBajaEmpleado(registro)(actor, id, fechaEgreso, "Renuncia");
    expect([...await owner`select motivo_egreso from public.empleados where id = ${id}`])
      .toEqual([{ motivo_egreso: "Renuncia" }]);
    expect([...await baja("2021-01-01")]).toEqual([{ error: "EMP-BAJA-INVALIDA" }]);
    expect(await estadoBaja()).toEqual([{ egreso: fechaEgreso, unidad: fechaEgreso, categoria: fechaEgreso }]);
    const legajoConBaja = await new DrizzleLectorEmpleados(db).consultar(actor, id, true);
    expect(legajoConBaja?.historia).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: "UNIDAD", hasta: fechaEgreso }),
      expect.objectContaining({ tipo: "CATEGORIA", hasta: fechaEgreso }),
    ]));
    await expect(desactivar(admin, entrada.unidadId)).resolves.toBeUndefined();
    expect(await owner`select activa from public.unidades_negocio where id = ${unidad.id}`).toEqual([{ activa: false }]);
    await expect(desactivarCategoria(actor, entrada.categoriaId)).resolves.toBeUndefined();
    expect(await owner`select activa from public.categorias where id = ${categoria.id}`).toEqual([{ activa: false }]);
  } finally {
    try {
      if (idCategoria) {
        await owner`delete from public.empleados where dni in (${dni}, ${otroDni})`;
        await owner`delete from public.categorias where id = ${idCategoria}`;
      }
      if (idUnidad) await owner`delete from public.unidades_negocio where id = ${idUnidad}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
