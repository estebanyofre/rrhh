import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { AltaEmpleado, RegistroEmpleados } from "@/application/personal/CrearEmpleado";
import type { OpcionesAltaEmpleado } from "@/application/personal/ConsultarOpcionesAlta";
import type { DatosEditablesEmpleado } from "@/application/personal/EditarEmpleado";
import type { CambioUnidadEmpleado } from "@/application/personal/CambiarUnidadEmpleado";
import type { CambioCategoriaEmpleado } from "@/application/personal/CambiarCategoriaEmpleado";
import { CAMPOS_OPCIONALES_EMPLEADO } from "@/application/personal/DatosOpcionalesEmpleado";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type EmpleadoId } from "@/domain/shared/Ids";

export class DrizzleRegistroEmpleados implements RegistroEmpleados {
  constructor(private readonly db: PostgresJsDatabase) {}

  async registrarBaja(actor: ContextoUsuario, id: EmpleadoId, fechaEgreso: string, motivo: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [resultado] = await tx.execute<{ error: string | null }>(sql`
        select private.registrar_baja_empleado(${id}::bigint, ${fechaEgreso}::date, ${motivo}::text) as error
      `);
      if (!resultado) throw new Error("No se obtuvo el resultado de la baja");
      if (resultado.error) throw new DomainError(resultado.error);
    });
  }

  async cambiarCategoria(actor: ContextoUsuario, datos: CambioCategoriaEmpleado): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [resultado] = await tx.execute<{ error: string | null }>(sql`
        select private.cambiar_categoria_empleado(${datos.empleadoId}::bigint, ${datos.categoriaId}::bigint,
          ${datos.vigenteDesde}::date, ${datos.motivo ?? null}) as error
      `);
      if (!resultado) throw new Error("No se obtuvo el resultado del cambio de categoría");
      if (resultado.error) throw new DomainError(resultado.error);
    });
  }

  async cambiarUnidad(actor: ContextoUsuario, datos: CambioUnidadEmpleado): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [resultado] = await tx.execute<{ error: string | null }>(sql`
        select private.cambiar_unidad_empleado(${datos.empleadoId}::bigint, ${datos.unidadId}::bigint,
          ${datos.vigenteDesde}::date, ${datos.motivo ?? null}) as error
      `);
      if (!resultado) throw new Error("No se obtuvo el resultado del cambio de unidad");
      if (resultado.error) throw new DomainError(resultado.error);
    });
  }

  async datosEditables(actor: ContextoUsuario, id: EmpleadoId): Promise<DatosEditablesEmpleado | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: DatosEditablesEmpleado | null }>(sql`
        select private.datos_editables_empleado(${id}::bigint) as datos
      `);
      return fila?.datos ?? null;
    });
  }

  async editar(actor: ContextoUsuario, id: EmpleadoId, cambios: DatosEditablesEmpleado): Promise<void> {
    const datos = Object.fromEntries(
      (["nombres", "apellido", "dni", ...CAMPOS_OPCIONALES_EMPLEADO] as const)
        .map((campo) => [campo.replace(/[A-Z]/g, (letra) => `_${letra.toLowerCase()}`), cambios[campo]]),
    );
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [resultado] = await tx.execute<{ error: string | null }>(sql`
        select private.editar_datos_empleado(${id}::bigint, ${JSON.stringify(datos)}::jsonb) as error
      `);
      if (!resultado) throw new Error("No se obtuvo el resultado de la edición");
      if (resultado.error) throw new DomainError(resultado.error);
    });
  }

  async opcionesAlta(actor: ContextoUsuario): Promise<OpcionesAltaEmpleado | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ opciones: OpcionesAltaEmpleado | null }>(sql`
        select private.opciones_alta_empleado() as opciones
      `);
      return fila?.opciones ?? null;
    });
  }

  async registrarConAsignaciones(actor: ContextoUsuario, datos: AltaEmpleado) {
    const opcionales = Object.fromEntries(CAMPOS_OPCIONALES_EMPLEADO.map((campo) => [campo, datos[campo]]));
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [resultado] = await tx.execute<{ id: string | null; error: string | null }>(sql`
        select id::text, error from private.registrar_empleado(
          ${datos.empresaId}::bigint, ${datos.unidadId}::bigint, ${datos.categoriaId}::bigint,
          ${datos.formaPagoId}::bigint, ${datos.dni}, ${datos.nombres}, ${datos.apellido}, ${datos.fechaIngreso}::date,
          ${JSON.stringify(opcionales)}::jsonb
        )
      `);
      if (resultado?.error) throw new DomainError(resultado.error);
      if (!resultado?.id) throw new Error("No se obtuvo el identificador del empleado");
      return idDe<"Empleado">(Number(resultado.id));
    });
  }
}
