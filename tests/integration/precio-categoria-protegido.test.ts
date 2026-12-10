import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearCambioPrecioCategoria } from "@/application/personal/CambiarPrecioCategoria";
import { crearEditarCategoria } from "@/application/personal/EditarCategoria";
import { empresaId, idDe } from "@/domain/shared/Ids";
import { DrizzleCambiosPrecio } from "@/infrastructure/persistence/drizzle/DrizzleCambiosPrecio";
import { DrizzleGeneracionPlanilla } from "@/infrastructure/persistence/drizzle/DrizzleGeneracionPlanilla";
import { DrizzleMisRecibos } from "@/infrastructure/persistence/drizzle/DrizzleMisRecibos";
import { DrizzleRegistroCategorias } from "@/infrastructure/persistence/drizzle/DrizzleRegistroCategorias";
import { unUsuario } from "@/testing/usuario";

/**
 * M1.3: un precio referenciado por una línea —incluso en borrador— está
 * protegido (RN-CAT-07): no se lo corrige ni se borra, el nombre se guarda
 * por separado, un alta fallida no cierra la vigencia previa y el nuevo
 * precio (UC-11) no toca el detalle ni el recibo de una planilla pagada.
 * Todo ocurre en una transacción que se revierte: no quedan datos.
 */
it("M1.3 · RN-CAT-07: el historial marca el precio en uso, el nombre se edita aparte y el nuevo precio no toca la línea", async () => {
  const url = process.env.DATABASE_URL_TEST;
  if (!url || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname)) {
    throw new Error("Se requiere PostgreSQL local");
  }
  const app = postgres(url, { max: 1, prepare: false });
  const revertir = new Error("Revertir fixture M1.3");
  const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
  try {
    await expect(drizzle(app).transaction(async (tx) => {
      const registro = new DrizzleRegistroCategorias(tx);
      const [empresa] = await tx.execute<{ id: string }>(sql`
        select id::text from public.empresas where nombre = 'RRHH Demo S.A.'
      `);
      if (!empresa) throw new Error("Falta la empresa local del seed");
      const categoriaId = await registro.registrarConPrimerPrecio(actor, {
        empresaId: empresaId(Number(empresa.id)),
        codigo: `M13-${randomUUID()}`,
        nombre: "Técnico",
        modalidad: "MENSUAL",
        importeCentavos: 350_000,
        vigenteDesde: "2499-01-01",
      });
      const historial = async () => {
        const resultado = await registro.consultarHistorial(actor, categoriaId);
        if (!resultado) throw new Error("Falta el historial de la categoría de prueba");
        return resultado;
      };
      expect((await historial()).precios[0]?.enUso).toBe(false);

      // Una línea en borrador ya referencia el precio (RN-CAT-07 la protege igual).
      const [unidad] = await tx.execute<{ id: string }>(sql`
        insert into public.unidades_negocio (empresa_id, codigo, nombre)
        values (${empresa.id}::bigint, ${randomUUID().slice(0, 8)}, 'Unidad M1.3')
        returning id::text
      `);
      const [periodo] = await tx.execute<{ id: string }>(sql`
        insert into public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
        values (${empresa.id}::bigint, 2499, 1, '2499-01-01', '2499-01-31')
        returning id::text
      `);
      const [planilla] = await tx.execute<{ id: string }>(sql`
        insert into public.planillas (periodo_id) values (${periodo!.id}::bigint) returning id::text
      `);
      const [forma] = await tx.execute<{ id: string }>(sql`
        select id::text from public.formas_pago where empresa_id = ${empresa.id}::bigint order by id limit 1
      `);
      const [empleado] = await tx.execute<{ id: string }>(sql`
        insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
        select g::text, 'Prueba', 'M1.3', '2020-01-01', ${forma!.id}::bigint
        from generate_series(91000000, 91001000) g
        where not exists (select 1 from public.empleados e where e.dni = g::text)
        order by g limit 1
        returning id::text
      `);
      const precioVigente = (await historial()).precios[0]!;
      await tx.execute(sql`
        insert into public.lineas_planilla (
          planilla_id, empleado_id, legajo, nombre_completo, unidad_negocio_id, unidad_negocio_nombre,
          categoria_id, categoria_nombre, modalidad, categoria_precio_id, importe_unitario,
          forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado
        ) values (
          ${planilla!.id}::bigint, ${empleado!.id}::bigint, 'M13-1', 'Prueba M1.3',
          ${unidad!.id}::bigint, 'Unidad M1.3', ${categoriaId}::bigint, 'Técnico', 'MENSUAL',
          ${precioVigente.id}::bigint, 3500.00, ${forma!.id}::bigint, 100, 0, 31, 31, 'BLOQUEADA'
        )
      `);
      expect((await historial()).precios[0]?.enUso).toBe(true);

      // El nombre se guarda por separado, sin tocar el precio protegido.
      const editar = crearEditarCategoria(registro);
      await editar(actor, { categoriaId, nombre: "Técnico senior" });
      const trasRenombrar = await historial();
      expect(trasRenombrar.nombre).toBe("Técnico senior");
      expect(trasRenombrar.precios[0]).toMatchObject({ importe: "3500.00", vigenteDesde: "2499-01-01" });

      // Corregir el precio protegido se rechaza, sin guardar tampoco el nombre del intento.
      await expect(editar(actor, {
        categoriaId, nombre: "Otro nombre", importeCentavos: 360_000, vigenteDesde: "2499-01-01",
      })).rejects.toMatchObject({ codigo: "CAT-PRECIO-EN-USO" });
      expect((await historial()).nombre).toBe("Técnico senior");

      // Borrar el precio referenciado también se rechaza (RN-CAT-07).
      const borrado = await tx.transaction(async (sp) => {
        await sp.execute(sql`
          delete from public.categoria_precios where id = ${precioVigente.id}::bigint
        `);
      }).then(() => null, (error: unknown) => error);
      const textoBorrado = [
        borrado instanceof Error ? borrado.message : "",
        (borrado as { cause?: { message?: string } } | null)?.cause?.message ?? "",
      ].join(" ");
      expect(textoBorrado).toContain("CAT-PRECIO-EN-USO");
      expect((await historial()).precios[0]).toMatchObject({ importe: "3500.00", vigenteHasta: null });

      // Un alta de precio que falla a mitad de camino no cierra la vigencia previa.
      const cambios = new DrizzleCambiosPrecio(tx);
      await expect(cambios.cambiar(actor, {
        categoriaId, importeCentavos: 0, vigenteDesde: "2499-02-01",
      })).rejects.toMatchObject({ cause: { code: "23514" } });
      await expect(crearCambioPrecioCategoria(cambios)(actor, {
        categoriaId, importeCentavos: 400_000, vigenteDesde: "2499-01-01",
      })).rejects.toMatchObject({ codigo: "CAT-VIGENCIA-SOLAPADA" });
      const trasFallos = await historial();
      expect(trasFallos.precios).toHaveLength(1);
      expect(trasFallos.precios[0]).toMatchObject({ importe: "3500.00", vigenteHasta: null });

      // La misma línea pasa a una planilla pagada con sus importes completos (detalle y recibo).
      await tx.execute(sql`
        update public.lineas_planilla set
          estado = 'OK', remuneracion_bruta = 3500.00, descuento_faltas = 0, base_calculo = 3500.00,
          base_relacion_dependencia = 3500.00, base_monotributo = 0, total_aportes = 0,
          total_contribuciones = 0, total_ajustes = 0, neto_relacion_dependencia = 3500.00,
          monto_monotributo = 0, neto_pagar = 3500.00, costo_laboral = 3500.00
        where legajo = 'M13-1'
      `);
      await tx.execute(sql`
        update public.empleados
        set usuario_id = '00000000-0000-4000-8000-000000000105'::uuid
        where id = ${empleado!.id}::bigint
      `);
      await tx.execute(sql`
        update public.planillas set estado = 'PAGADA', pagada_en = '2499-02-15'
        where id = ${planilla!.id}::bigint
      `);

      // UC-11: el nuevo precio cierra el anterior el día previo y la línea conserva su importe.
      await crearCambioPrecioCategoria(new DrizzleCambiosPrecio(tx))(actor, {
        categoriaId, importeCentavos: 400_000, vigenteDesde: "2499-03-01",
      });
      const trasPrecio = await historial();
      expect(trasPrecio.precios).toHaveLength(2);
      expect(trasPrecio.precios[0]).toMatchObject({
        importe: "4000.00", vigenteDesde: "2499-03-01", vigenteHasta: null, enUso: false,
      });
      expect(trasPrecio.precios[1]).toMatchObject({
        importe: "3500.00", vigenteDesde: "2499-01-01", vigenteHasta: "2499-02-28", enUso: true,
      });

      const [linea] = await tx.execute<{ importeUnitario: string; precioId: string }>(sql`
        select importe_unitario::text as "importeUnitario", categoria_precio_id::text as "precioId"
        from public.lineas_planilla where legajo = 'M13-1'
      `);
      expect(linea).toEqual({ importeUnitario: "3500.00", precioId: precioVigente.id });

      // El detalle de la planilla pagada y el recibo del empleado conservan el importe original.
      const detalle = await new DrizzleGeneracionPlanilla(tx)
        .consultar(actor, idDe<"PeriodoLiquidacion">(Number(periodo!.id)));
      expect(detalle[0]).toMatchObject({ estado: "PAGADA" });
      expect(detalle[0]?.lineas[0]).toMatchObject({
        legajo: "M13-1", estado: "OK", bruta: 3500, neto: 3500,
      });
      const actorEmpleado = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });
      const recibos = await new DrizzleMisRecibos(tx).consultar(actorEmpleado);
      expect(recibos).toHaveLength(1);
      expect(recibos[0]).toMatchObject({ legajo: "M13-1", anio: 2499, mes: 1, bruta: 3500, neto: 3500 });

      throw revertir;
    })).rejects.toBe(revertir);
  } finally {
    await app.end();
  }
});
