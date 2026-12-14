import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  ConfirmacionFeriadoNueva,
  ConfirmacionFeriadoVista,
  DiaCalendarioVista,
  RegistroCalendarioFeriados,
  ResultadoConfirmacionFeriadoMcp, ResultadoCorregidoDiaMcp, ResultadoEliminadoDiaMcp,
  ResultadoGuardadoDiaMcp,
} from "@/application/liquidacion/CalendarioFeriados";
import type { ResultadoPreparacionConfirmacionMcp } from "@/application/personal/RegistrarBajaEmpleado";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import {
  estadoConfirmacionDe,
  minutosEfectivosTotales,
  type CorreccionDiaCalendario,
  type DiaCalendarioNuevo,
  type TipoCalendario,
} from "@/domain/liquidacion/CalendarioFeriados";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * TK-68: persistencia del calendario por empresa (UC-75) y de la confirmación
 * de tramos efectivos en feriados nacionales (UC-76). Cada operación corre en
 * una transacción con el usuario y la empresa activa fijados, y delega en las
 * funciones `private.*`, que vuelven a verificar permiso, empresa, reglas y
 * devuelven el código de error estable o `NULL`. El consumo para liquidar es
 * `private.calendario_empresa_en_rango(desde, hasta)`; el horario previsto no
 * se lee acá porque no acredita trabajo (RN-LIQ-48).
 */
export class DrizzleCalendarioFeriados implements RegistroCalendarioFeriados {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardarDia(actor: ContextoUsuario, datos: DiaCalendarioNuevo): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.guardar_calendario_empresa(${datos.fecha}::date, ${datos.nombre},
        ${datos.tipo}::public.calendario_tipo) as error`);
  }

  /**
   * Escritura MCP: la función SQL reclama la clave dentro de la misma
   * transacción que crea el día y audita; el resultado solo se devuelve
   * cuando Drizzle confirma el commit.
   */
  async guardarDiaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DiaCalendarioNuevo,
  ): Promise<ResultadoGuardadoDiaMcp> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        fecha: string | Date | null; nombre: string | null; tipo: string | null;
      }>(sql`
        select * from private.guardar_dia_calendario_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${datos.fecha}::date, ${datos.nombre},
          ${datos.tipo}::public.calendario_tipo
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado del guardado MCP del calendario.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null || !fila.fecha || !fila.nombre || !fila.tipo) {
        throw new Error("La escritura MCP del calendario no devolvió el día guardado.");
      }
      const fecha = fila.fecha instanceof Date ? fila.fecha.toISOString().slice(0, 10) : String(fila.fecha);
      return {
        id: Number(fila.id),
        fecha,
        nombre: fila.nombre,
        tipo: fila.tipo === "DIA_NO_LABORABLE" ? "DIA_NO_LABORABLE" : "FERIADO_NACIONAL",
        repetida: fila.repetida === true,
      };
    });
  }

  async corregirDiaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: number, datos: CorreccionDiaCalendario,
  ): Promise<ResultadoCorregidoDiaMcp> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        fecha: string | Date | null; nombre: string | null; tipo: string | null;
      }>(sql`
        select * from private.corregir_dia_calendario_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${id}::bigint, ${datos.nombre},
          ${datos.tipo}::public.calendario_tipo
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la corrección MCP del calendario.");
      if (fila.error) throw new DomainError(fila.error);
      return vistaDiaMcp(fila);
    });
  }

  async eliminarDiaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: number,
  ): Promise<ResultadoEliminadoDiaMcp> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        fecha: string | Date | null; nombre: string | null; tipo: string | null; eliminado: boolean;
      }>(sql`
        select * from private.eliminar_dia_calendario_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${id}::bigint
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la eliminación MCP del calendario.");
      if (fila.error) throw new DomainError(fila.error);
      return { ...vistaDiaMcp(fila), eliminado: true as const };
    });
  }

  async corregirDia(actor: ContextoUsuario, id: number, datos: CorreccionDiaCalendario): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.corregir_calendario_empresa(${id}::bigint, ${datos.nombre},
        ${datos.tipo}::public.calendario_tipo) as error`);
  }

  async eliminarDia(actor: ContextoUsuario, id: number): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.eliminar_calendario_empresa(${id}::bigint) as error`);
  }

  async consultarCalendario(
    actor: ContextoUsuario,
    desde: string,
    hasta: string,
  ): Promise<readonly DiaCalendarioVista[]> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ datos: DiaPlano[] | null }>(sql`
        select private.consultar_calendario_empresa(${desde}::date, ${hasta}::date) as datos`);
      return (fila?.datos ?? []).map((d) => ({
        id: Number(d.id),
        fecha: String(d.fecha),
        nombre: d.nombre,
        tipo: d.tipo === "DIA_NO_LABORABLE" ? "DIA_NO_LABORABLE" : "FERIADO_NACIONAL",
      }));
    });
  }

  async guardarConfirmacion(actor: ContextoUsuario, datos: ConfirmacionFeriadoNueva): Promise<void> {
    await this.ejecutar(actor, sql`
      select private.guardar_confirmacion_feriado(${datos.empleadoId}::bigint,
        ${datos.calendarioId}::bigint, ${JSON.stringify(datos.tramos)}::text::jsonb,
        ${datos.motivo}) as error`);
  }

  async prepararConfirmacionMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: ConfirmacionFeriadoNueva,
  ): Promise<ResultadoPreparacionConfirmacionMcp> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{
        error: string | null; confirmacion_id: number | string | null; repetida: boolean;
        expira_en: string | Date | null; resumen: Record<string, unknown> | null;
      }>(sql`
        select * from private.preparar_confirmacion_feriado_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${datos.empleadoId}::bigint, ${datos.calendarioId}::bigint,
          ${JSON.stringify(datos.tramos)}::text::jsonb, ${datos.motivo}
        )`);
      if (!fila) throw new Error("No se obtuvo la preparación MCP de la confirmación de feriado.");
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

  async ejecutarConfirmacionMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number, datos: ConfirmacionFeriadoNueva,
  ): Promise<ResultadoConfirmacionFeriadoMcp> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        empleado_id: number | string | null; calendario_id: number | string | null; estado: string | null;
      }>(sql`
        select * from private.confirmar_feriado_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${confirmacionId}::bigint, ${datos.empleadoId}::bigint,
          ${datos.calendarioId}::bigint, ${JSON.stringify(datos.tramos)}::text::jsonb, ${datos.motivo}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la confirmación MCP de feriado.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null || fila.empleado_id === null || fila.calendario_id === null || !fila.estado) {
        throw new Error("La confirmación MCP de feriado no devolvió el resultado guardado.");
      }
      return {
        confirmacionId: Number(fila.id),
        empleadoId: Number(fila.empleado_id) as EmpleadoId,
        calendarioId: Number(fila.calendario_id),
        estado: fila.estado === "CONFIRMADA_SIN_TRABAJO" ? "CONFIRMADA_SIN_TRABAJO" : "CONFIRMADA_CON_TRABAJO",
        repetida: fila.repetida === true,
      };
    });
  }

  async consultarConfirmacion(
    actor: ContextoUsuario,
    empleadoId: EmpleadoId,
    calendarioId: number,
  ): Promise<ConfirmacionFeriadoVista | null> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ datos: ConfirmacionPlana | null }>(sql`
        select private.consultar_confirmacion_feriado(${empleadoId}::bigint,
          ${calendarioId}::bigint) as datos`);
      return fila?.datos ? vistaDeConfirmacion(fila.datos, empleadoId, calendarioId) : null;
    });
  }

  async consultarConfirmaciones(
    actor: ContextoUsuario,
    calendarioId: number,
  ): Promise<readonly ConfirmacionFeriadoVista[]> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ datos: ConfirmacionPlana[] | null }>(sql`
        select private.consultar_confirmaciones_feriado(${calendarioId}::bigint) as datos`);
      return (fila?.datos ?? []).map((c) =>
        vistaDeConfirmacion(c, Number(c.empleadoId) as EmpleadoId, calendarioId));
    });
  }

  private async ejecutar(actor: ContextoUsuario, consulta: ReturnType<typeof sql>): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ error: string | null }>(consulta);
      if (!fila) throw new Error("No se obtuvo el resultado del calendario de feriados.");
      if (fila.error) throw new DomainError(fila.error);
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

function vistaDiaMcp(fila: {
  id: number | string | null; repetida: boolean;
  fecha: string | Date | null; nombre: string | null; tipo: string | null;
}): ResultadoGuardadoDiaMcp {
  if (fila.id === null || !fila.fecha || !fila.nombre || !fila.tipo) {
    throw new Error("La escritura MCP del calendario no devolvió el día guardado.");
  }
  return {
    id: Number(fila.id),
    fecha: fila.fecha instanceof Date ? fila.fecha.toISOString().slice(0, 10) : String(fila.fecha),
    nombre: fila.nombre,
    tipo: fila.tipo === "DIA_NO_LABORABLE" ? "DIA_NO_LABORABLE" : "FERIADO_NACIONAL",
    repetida: fila.repetida === true,
  };
}

function vistaDeConfirmacion(
  plano: ConfirmacionPlana,
  empleadoId: EmpleadoId,
  calendarioId: number,
): ConfirmacionFeriadoVista {
  const tramos = (plano.tramos ?? []).map((t) => ({ desde: Number(t.desde), hasta: Number(t.hasta) }));
  return {
    confirmacionId: Number(plano.confirmacionId),
    empleadoId,
    calendarioId,
    fecha: String(plano.fecha),
    tipo: plano.tipo === "DIA_NO_LABORABLE" ? ("DIA_NO_LABORABLE" as TipoCalendario) : ("FERIADO_NACIONAL" as TipoCalendario),
    nombre: plano.nombre,
    tramos,
    minutosEfectivos: minutosEfectivosTotales(tramos),
    estado: estadoConfirmacionDe(tramos) as ConfirmacionFeriadoVista["estado"],
    motivo: plano.motivo,
    confirmadoPor: plano.confirmadoPor as ConfirmacionFeriadoVista["confirmadoPor"],
    confirmadoEn: String(plano.confirmadoEn),
  };
}

interface DiaPlano {
  id: number;
  fecha: string;
  nombre: string;
  tipo: string;
}

interface ConfirmacionPlana {
  confirmacionId: number;
  empleadoId: number;
  calendarioId: number;
  fecha: string;
  tipo: string;
  nombre: string;
  motivo: string;
  confirmadoPor: string;
  confirmadoEn: string;
  tramos: Array<{ desde: number; hasta: number }> | null;
}
