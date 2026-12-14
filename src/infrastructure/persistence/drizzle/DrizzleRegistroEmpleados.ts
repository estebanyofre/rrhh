import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type {
  AltaEmpleado, RegistroEmpleados, RegistroEmpleadosMcp, ResultadoAltaEmpleadoMcp,
} from "@/application/personal/CrearEmpleado";
import type { OpcionesAltaEmpleado } from "@/application/personal/ConsultarOpcionesAlta";
import type {
  DatosEditablesEmpleado, RegistroEdicionEmpleadoMcp, ResultadoEdicionEmpleadoMcp,
} from "@/application/personal/EditarEmpleado";
import type {
  CambioUnidadEmpleado, RegistroCambioUnidadEmpleadoMcp, ResultadoCambioUnidadEmpleadoMcp,
} from "@/application/personal/CambiarUnidadEmpleado";
import type {
  CambioCategoriaEmpleado, RegistroCambioCategoriaEmpleadoMcp, ResultadoCambioCategoriaEmpleadoMcp,
} from "@/application/personal/CambiarCategoriaEmpleado";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type {
  RegistroBajaEmpleadoMcp, ResultadoBajaEmpleadoMcp, ResultadoPreparacionConfirmacionMcp,
} from "@/application/personal/RegistrarBajaEmpleado";
import { CAMPOS_OPCIONALES_EMPLEADO } from "@/application/personal/DatosOpcionalesEmpleado";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type EmpleadoId } from "@/domain/shared/Ids";

export class DrizzleRegistroEmpleados implements
  RegistroEmpleados, RegistroEmpleadosMcp, RegistroEdicionEmpleadoMcp,
  RegistroCambioUnidadEmpleadoMcp, RegistroCambioCategoriaEmpleadoMcp, RegistroBajaEmpleadoMcp {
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

  async crearMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: AltaEmpleado,
  ): Promise<ResultadoAltaEmpleadoMcp> {
    const opcionales = Object.fromEntries(CAMPOS_OPCIONALES_EMPLEADO.map((campo) => [campo, datos[campo]]));
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        empleado_id: number | string | null;
      }>(sql`
        select * from private.crear_empleado_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${datos.unidadId}::bigint,
          ${datos.categoriaId}::bigint, ${datos.formaPagoId}::bigint, ${datos.dni},
          ${datos.nombres}, ${datos.apellido}, ${datos.fechaIngreso}::date,
          ${JSON.stringify(opcionales)}::jsonb
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado del alta MCP del empleado.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.empleado_id === null) throw new Error("El alta MCP no devolvió el empleado creado.");
      return { empleadoId: idDe<"Empleado">(Number(fila.empleado_id)), repetida: fila.repetida === true };
    });
  }

  async editarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: EmpleadoId, cambios: DatosEditablesEmpleado,
  ): Promise<ResultadoEdicionEmpleadoMcp> {
    const datos = Object.fromEntries(
      (["nombres", "apellido", "dni", ...CAMPOS_OPCIONALES_EMPLEADO] as const)
        .map((campo) => [campo.replace(/[A-Z]/g, (letra) => `_${letra.toLowerCase()}`), cambios[campo]]),
    );
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; repetida: boolean; empleado_id: number | string | null;
      }>(sql`
        select * from private.editar_empleado_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${id}::bigint, ${JSON.stringify(datos)}::jsonb
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la edición MCP del empleado.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.empleado_id === null) throw new Error("La edición MCP no devolvió el empleado.");
      return { empleadoId: idDe<"Empleado">(Number(fila.empleado_id)), repetida: fila.repetida === true };
    });
  }

  async cambiarUnidadMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: CambioUnidadEmpleado,
  ): Promise<ResultadoCambioUnidadEmpleadoMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; repetida: boolean; empleado_id: number | string | null;
        unidad_id: number | string | null; vigente_desde: string | Date | null;
      }>(sql`
        select * from private.cambiar_unidad_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${datos.empleadoId}::bigint, ${datos.unidadId}::bigint,
          ${datos.vigenteDesde}::date, ${datos.motivo ?? null}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado del cambio MCP de unidad.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.empleado_id === null || fila.unidad_id === null || !fila.vigente_desde) {
        throw new Error("El cambio MCP de unidad no devolvió la asignación guardada.");
      }
      return {
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        unidadId: idDe<"UnidadNegocio">(Number(fila.unidad_id)),
        vigenteDesde: fechaISO(fila.vigente_desde),
        repetida: fila.repetida === true,
      };
    });
  }

  async cambiarCategoriaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: CambioCategoriaEmpleado,
  ): Promise<ResultadoCambioCategoriaEmpleadoMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; repetida: boolean; empleado_id: number | string | null;
        categoria_id: number | string | null; vigente_desde: string | Date | null;
      }>(sql`
        select * from private.cambiar_categoria_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${datos.empleadoId}::bigint, ${datos.categoriaId}::bigint,
          ${datos.vigenteDesde}::date, ${datos.motivo ?? null}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado del cambio MCP de categoría.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.empleado_id === null || fila.categoria_id === null || !fila.vigente_desde) {
        throw new Error("El cambio MCP de categoría no devolvió la asignación guardada.");
      }
      return {
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        categoriaId: idDe<"Categoria">(Number(fila.categoria_id)),
        vigenteDesde: fechaISO(fila.vigente_desde),
        repetida: fila.repetida === true,
      };
    });
  }

  async prepararBajaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: EmpleadoId, fechaEgreso: string, motivo: string,
  ): Promise<ResultadoPreparacionConfirmacionMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; confirmacion_id: number | string | null; repetida: boolean;
        expira_en: string | Date | null; resumen: Record<string, unknown> | null;
      }>(sql`
        select * from private.preparar_baja_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${id}::bigint, ${fechaEgreso}::date, ${motivo}
        )`);
      if (!fila) throw new Error("No se obtuvo la preparación MCP de la baja.");
      if (fila.error) throw new DomainError(fila.error);
      return preparacionDesdeFila(fila);
    });
  }

  async ejecutarBajaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number,
    id: EmpleadoId, fechaEgreso: string, motivo: string,
  ): Promise<ResultadoBajaEmpleadoMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
      }>(sql`
        select * from private.registrar_baja_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${confirmacionId}::bigint, ${id}::bigint,
          ${fechaEgreso}::date, ${motivo}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la baja MCP confirmada.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null) throw new Error("La baja MCP no devolvió el empleado.");
      return { empleadoId: idDe<"Empleado">(Number(fila.id)), repetida: fila.repetida === true };
    });
  }
}

function preparacionDesdeFila(fila: {
  confirmacion_id: number | string | null; repetida: boolean;
  expira_en: string | Date | null; resumen: Record<string, unknown> | null;
}): ResultadoPreparacionConfirmacionMcp {
  if (fila.confirmacion_id === null || !fila.expira_en || !fila.resumen) {
    throw new Error("La preparación MCP no devolvió la confirmación.");
  }
  return {
    confirmacionId: Number(fila.confirmacion_id),
    expiraEn: fila.expira_en instanceof Date ? fila.expira_en.toISOString() : String(fila.expira_en),
    resumen: fila.resumen,
    repetida: fila.repetida === true,
  };
}

function fechaISO(valor: string | Date): string {
  return valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor);
}
