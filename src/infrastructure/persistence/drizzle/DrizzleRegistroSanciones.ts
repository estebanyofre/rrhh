import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type {
  DatosRegistroSancionMcp, RegistroSancionesMcp, ResultadoAnulacionSancionMcp,
  ResultadoRegistroSancionMcp,
} from "@/application/disciplina/GestionarSancionesMcp";
import type { ResultadoPreparacionConfirmacionMcp } from "@/application/personal/RegistrarBajaEmpleado";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";

type Opcion = { id: string; nombre: string };
type Consulta = {
  empleados: Opcion[];
  niveles: Opcion[];
  sanciones: { id: string; empleado: string; titulo: string; nivel: string; aplicacion: string; vencimiento: string; estado: string }[];
};

export class DrizzleRegistroSanciones implements RegistroSancionesMcp {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async anular(actor: ContextoUsuario, sancion: IdDe<"Sancion">, motivo: string): Promise<void> {
    exigirPermiso(actor, "sanciones:anular");
    if (actor.perfil !== "RRHH") throw new DomainError("AUT-SIN-PERMISO");
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.anular_sancion(${sancion}::bigint, ${motivo}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la anulación.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultar(actor: ContextoUsuario): Promise<Consulta> {
    exigirPermiso(actor, "disciplina:leer");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: Consulta }>(sql`select private.consultar_sanciones() as datos`);
      return fila?.datos ?? { empleados: [], niveles: [], sanciones: [] };
    });
  }

  async registrar(actor: ContextoUsuario, datos: {
    empleado: EmpleadoId; nivel: IdDe<"NivelSancion">; hecho: string; aplicacion: string; titulo: string; descripcion: string | null;
  }) {
    exigirPermiso(actor, "sanciones:registrar");
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.registrar_sancion(${datos.empleado}::bigint, ${datos.nivel}::bigint,
          ${datos.hecho}::date, ${datos.aplicacion}::date, ${datos.titulo}, ${datos.descripcion}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado del registro de sanción.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async prepararRegistroMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosRegistroSancionMcp,
  ): Promise<ResultadoPreparacionConfirmacionMcp> {
    return this.transaccionPreparacion(actor, sql`
      select * from private.preparar_registro_sancion_mcp(
        ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
        ${sello.correlacion}::uuid, ${datos.empleadoId}::bigint, ${datos.nivelId}::bigint,
        ${datos.fechaHecho}::date, ${datos.fechaAplicacion}::date, ${datos.titulo}, ${datos.descripcion}
      )`);
  }

  async ejecutarRegistroMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number, datos: DatosRegistroSancionMcp,
  ): Promise<ResultadoRegistroSancionMcp> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
      }>(sql`
        select * from private.registrar_sancion_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${confirmacionId}::bigint, ${datos.empleadoId}::bigint,
          ${datos.nivelId}::bigint, ${datos.fechaHecho}::date, ${datos.fechaAplicacion}::date,
          ${datos.titulo}, ${datos.descripcion}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado del registro MCP de la sanción.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null) throw new Error("El registro MCP de sanción no devolvió la sanción creada.");
      return {
        sancionId: Number(fila.id),
        empleadoId: datos.empleadoId,
        repetida: fila.repetida === true,
      };
    });
  }

  async prepararAnulacionMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, sancionId: IdDe<"Sancion">, motivo: string,
  ): Promise<ResultadoPreparacionConfirmacionMcp> {
    return this.transaccionPreparacion(actor, sql`
      select * from private.preparar_anulacion_sancion_mcp(
        ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
        ${sello.correlacion}::uuid, ${sancionId}::bigint, ${motivo}
      )`);
  }

  async ejecutarAnulacionMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number,
    sancionId: IdDe<"Sancion">, motivo: string,
  ): Promise<ResultadoAnulacionSancionMcp> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean; estado: string | null;
      }>(sql`
        select * from private.anular_sancion_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${confirmacionId}::bigint, ${sancionId}::bigint, ${motivo}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la anulación MCP de la sanción.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null || !fila.estado) throw new Error("La anulación MCP no devolvió el estado guardado.");
      const [sancion] = await tx.execute<{ empleado_id: number | string }>(sql`
        select empleado_id from private.sancion_resumen_mcp(${sancionId}::bigint)`);
      if (!sancion) throw new Error("La anulación MCP no devolvió el empleado de la sanción.");
      return {
        sancionId: Number(fila.id),
        empleadoId: Number(sancion.empleado_id) as EmpleadoId,
        estado: fila.estado,
        repetida: fila.repetida === true,
      };
    });
  }

  private async transaccionPreparacion(actor: ContextoUsuario, consulta: ReturnType<typeof sql>) {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{
        error: string | null; confirmacion_id: number | string | null; repetida: boolean;
        expira_en: string | Date | null; resumen: Record<string, unknown> | null;
      }>(consulta);
      if (!fila) throw new Error("No se obtuvo la preparación MCP de la sanción.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.confirmacion_id === null || !fila.expira_en || !fila.resumen) {
        throw new Error("La preparación MCP no devolvió la confirmación.");
      }
      return {
        confirmacionId: Number(fila.confirmacion_id),
        expiraEn: fila.expira_en instanceof Date ? fila.expira_en.toISOString() : String(fila.expira_en),
        resumen: fila.resumen,
        repetida: fila.repetida === true,
      };
    });
  }

  private async fijarContexto(
    tx: Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0],
    actor: ContextoUsuario,
  ): Promise<void> {
    await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
    await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
  }
}
