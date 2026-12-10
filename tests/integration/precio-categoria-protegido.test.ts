import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearCambioPrecioCategoria } from "@/application/personal/CambiarPrecioCategoria";
import { crearEditarCategoria } from "@/application/personal/EditarCategoria";
import { empresaId } from "@/domain/shared/Ids";
import { DrizzleCambiosPrecio } from "@/infrastructure/persistence/drizzle/DrizzleCambiosPrecio";
import { DrizzleRegistroCategorias } from "@/infrastructure/persistence/drizzle/DrizzleRegistroCategorias";
import { unUsuario } from "@/testing/usuario";

/**
 * M1.3: un precio referenciado por una línea —incluso en borrador— está
 * protegido (RN-CAT-07); el nombre se guarda por separado y el nuevo precio
 * (UC-11) cierra el anterior sin tocar la línea ya generada. Todo ocurre en
 * una transacción que se revierte: no quedan datos en la base de pruebas.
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

      throw revertir;
    })).rejects.toBe(revertir);
  } finally {
    await app.end();
  }
});
