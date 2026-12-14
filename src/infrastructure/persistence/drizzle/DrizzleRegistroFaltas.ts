import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { DatosRegistroFalta, ResultadoRegistroFaltaMcp } from "@/application/disciplina/RegistrarFalta";
import type { ResultadoRevisionFaltaMcp } from "@/application/disciplina/RevisarJustificacion";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { FaltaDelMes } from "@/application/disciplina/FaltaDelMes";
import { idDe, type EmpleadoId, type IdDe } from "@/domain/shared/Ids";
import { propagarErrorPeriodoPagado } from "./errorPeriodoPagado";
import { DrizzleGeneracionPlanilla } from "./DrizzleGeneracionPlanilla";

type Opcion = { id: string; nombre: string };

export class DrizzleRegistroFaltas {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async consultarDisciplinaLegajo(actor: ContextoUsuario, empleado: EmpleadoId, seccion: "faltas" | "sanciones") {
    exigirPermiso(actor, "disciplina:leer");
    exigirPermiso(actor, "personal:leer");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ registros: {
        id: string; titulo: string; desde: string; hasta: string; estado: string; nivel?: string;
      }[] | null }>(sql`select private.disciplina_del_legajo(${empleado}::bigint, ${seccion}) as registros`);
      return fila?.registros ?? null;
    });
  }

  async borrar(actor: ContextoUsuario, falta: IdDe<"Falta">): Promise<string[]> {
    exigirPermiso(actor, "faltas:revisar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ resultado: { rutas?: string[]; error?: string; periodos?: number[]; empleadoId?: number } }>(sql`
        select private.borrar_falta_y_preparar_regeneracion(${falta}::bigint) as resultado
      `);
      if (fila?.resultado.error) throw new DomainError(fila.resultado.error);
      if (!fila?.resultado.rutas || !fila.resultado.periodos || !fila.resultado.empleadoId) {
        throw new Error("No se obtuvo el resultado del borrado.");
      }
      const { rutas, periodos, empleadoId } = fila.resultado;
      const planillas = new DrizzleGeneracionPlanilla(tx);
      for (const periodo of periodos) {
        await planillas.regenerarPorFalta(actor, idDe<"PeriodoLiquidacion">(periodo), idDe<"Empleado">(empleadoId));
      }
      return rutas;
    }).catch(propagarErrorPeriodoPagado);
  }

  async detalleRevision(actor: ContextoUsuario, falta: IdDe<"Falta">) {
    exigirPermiso(actor, "faltas:revisar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        estado: string; justificacion: string | null; motivo: string | null;
        empleado: string; tipo: string; desde: string; hasta: string;
      }>(sql`select * from private.detalle_revision_falta(${falta}::bigint)`);
      return fila ?? null;
    });
  }

  async revisar(actor: ContextoUsuario, falta: IdDe<"Falta">, aprobar: boolean, motivo?: string): Promise<void> {
    exigirPermiso(actor, "faltas:revisar");
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.revisar_justificacion(${falta}::bigint, ${aprobar}::boolean, ${motivo ?? null}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la revisión.");
      if (fila.error) throw new DomainError(fila.error);
    }).catch(propagarErrorPeriodoPagado);
  }

  async listarMes(actor: ContextoUsuario, inicio: string): Promise<FaltaDelMes[]> {
    exigirPermiso(actor, "disciplina:leer");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ faltas: FaltaDelMes[] }>(sql`
        select private.faltas_del_mes(${inicio}::date) as faltas
      `);
      return fila?.faltas ?? [];
    });
  }

  async opciones(actor: ContextoUsuario) {
    exigirPermiso(actor, "faltas:registrar");
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ opciones: { empleados: Opcion[]; tipos: Opcion[] } }>(sql`
        select private.opciones_registrar_falta() as opciones
      `);
      return fila?.opciones ?? { empleados: [], tipos: [] };
    });
  }

  async guardar(actor: ContextoUsuario, datos: DatosRegistroFalta): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.registrar_falta(${datos.empleadoId}::bigint, ${datos.tipoFaltaId}::bigint,
          ${datos.desde}::date, ${datos.hasta}::date) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado del registro de la falta.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async guardarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosRegistroFalta,
  ): Promise<ResultadoRegistroFaltaMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        empleado_id: number | string | null; tipo_falta_id: number | string | null;
        desde: string | Date | null; hasta: string | Date | null;
      }>(sql`
        select * from private.registrar_falta_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${datos.empleadoId}::bigint, ${datos.tipoFaltaId}::bigint,
          ${datos.desde}::date, ${datos.hasta}::date
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado del registro MCP de la falta.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null || fila.empleado_id === null || fila.tipo_falta_id === null || !fila.desde || !fila.hasta) {
        throw new Error("El registro MCP de la falta no devolvió la falta guardada.");
      }
      const fecha = (valor: string | Date) => valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor);
      return {
        id: Number(fila.id),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        tipoFaltaId: idDe<"TipoFalta">(Number(fila.tipo_falta_id)),
        desde: fecha(fila.desde),
        hasta: fecha(fila.hasta),
        repetida: fila.repetida === true,
      };
    });
  }

  async revisarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, falta: IdDe<"Falta">,
    aprobar: boolean, motivo: string | null,
  ): Promise<ResultadoRevisionFaltaMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        empleado_id: number | string | null; estado: string | null;
      }>(sql`
        select * from private.revisar_justificacion_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${falta}::bigint, ${aprobar}::boolean, ${motivo}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la revisión MCP de la falta.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null || fila.empleado_id === null || !fila.estado) {
        throw new Error("La revisión MCP de la falta no devolvió el estado guardado.");
      }
      return {
        id: Number(fila.id),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        estado: fila.estado,
        repetida: fila.repetida === true,
      };
    }).catch(propagarErrorPeriodoPagado);
  }
}
