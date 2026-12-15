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
import { calcularJornadasProgramadas } from "@/domain/personal/JornadasProgramadas";
import type { VigenciaHorario } from "@/domain/personal/Horario";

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
        ${datos.tipo}::public.calendario_tipo, ${datos.pagaSiNoTrabaja ?? false}::boolean) as error`);
  }

  /**
   * TK-103 · UC-102: importar los días seleccionados en una sola transacción
   * (la función privada saltea los que ya existen y audita cada fila).
   */
  async guardarDiasImportados(actor: ContextoUsuario, datos: readonly DiaCalendarioNuevo[]): Promise<number> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ error: string | null; insertados: number | string | null }>(sql`
        select * from private.importar_dias_calendario(${JSON.stringify(datos)}::text::jsonb)`);
      if (!fila) throw new Error("No se obtuvo el resultado de la importación de feriados.");
      if (fila.error) throw new DomainError(fila.error);
      return Number(fila.insertados ?? 0);
    });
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
        paga_si_no_trabaja: boolean | null;
      }>(sql`
        select * from private.guardar_dia_calendario_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${datos.fecha}::date, ${datos.nombre},
          ${datos.tipo}::public.calendario_tipo, ${datos.pagaSiNoTrabaja ?? false}::boolean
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
        pagaSiNoTrabaja: fila.paga_si_no_trabaja === true,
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
        paga_si_no_trabaja: boolean | null;
      }>(sql`
        select * from private.corregir_dia_calendario_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${id}::bigint, ${datos.nombre},
          ${datos.tipo}::public.calendario_tipo, ${datos.pagaSiNoTrabaja ?? false}::boolean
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
        paga_si_no_trabaja: boolean | null;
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
        ${datos.tipo}::public.calendario_tipo, ${datos.pagaSiNoTrabaja ?? false}::boolean) as error`);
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
        pagaSiNoTrabaja: d.pagaSiNoTrabaja === true,
      }));
    });
  }

  /**
   * TK-103 (ronda 2) · UC-76 confirmación masiva: el día puntual del calendario
   * de la empresa activa, o `null` si no existe o el actor no administra feriados.
   */
  async diaCalendario(actor: ContextoUsuario, calendarioId: number): Promise<DiaCalendarioVista | null> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [fila] = await tx.execute<{ datos: DiaPlano | null }>(sql`
        select private.dia_calendario_por_id(${calendarioId}::bigint) as datos`);
      const d = fila?.datos;
      if (!d) return null;
      return {
        id: Number(d.id),
        fecha: String(d.fecha),
        nombre: d.nombre,
        tipo: d.tipo === "DIA_NO_LABORABLE" ? "DIA_NO_LABORABLE" : "FERIADO_NACIONAL",
        pagaSiNoTrabaja: d.pagaSiNoTrabaja === true,
      };
    });
  }

  /**
   * TK-103 (ronda 2) · UC-76 masiva: tramos de la jornada programada del legajo
   * en `fecha` sin la excepción de ese día (lo que hubiera trabajado). Sin
   * horario, sin fechas activas o sin tramos devuelve la lista vacía.
   */
  async jornadaSinExcepcionDelDia(
    actor: ContextoUsuario, empleadoId: EmpleadoId, fecha: string,
  ): Promise<{ tramos: readonly { desde: number; hasta: number }[] }> {
    return this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      const [filaHorarios] = await tx.execute<{ datos: readonly VigenciaHorario[] | null }>(sql`
        select private.horarios_de_empleado(${empleadoId}::bigint) as datos`);
      const [filaFechas] = await tx.execute<{
        datos: { fechaIngreso: string; fechaEgreso: string | null } | null;
      }>(sql`select private.fechas_activas_empleado(${empleadoId}::bigint) as datos`);
      const horarios = filaHorarios?.datos ?? [];
      const fechas = filaFechas?.datos;
      if (horarios.length === 0 || !fechas) return { tramos: [] };
      const sinExcepcion = horarios.map((horario) => ({
        ...horario,
        excepciones: horario.excepciones.filter((excepcion) => excepcion.fecha !== fecha),
      }));
      const [jornada] = calcularJornadasProgramadas({
        horarios: sinExcepcion,
        fechaIngreso: String(fechas.fechaIngreso),
        fechaEgreso: fechas.fechaEgreso === null ? null : String(fechas.fechaEgreso),
        desde: fecha,
        hasta: fecha,
      });
      return { tramos: (jornada?.tramos ?? []).map((t) => ({ desde: t.desde, hasta: t.hasta })) };
    });
  }

  /**
   * TK-103 (ronda 2) · UC-76 masiva: guarda todas las confirmaciones en una
   * sola transacción delegando en la función privada de confirmación (que
   * vuelve a verificar día, legajo activo, tramos y solapes; si una falla se
   * revierte todo).
   */
  async guardarConfirmaciones(
    actor: ContextoUsuario, datos: readonly ConfirmacionFeriadoNueva[],
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.fijarContexto(tx, actor);
      for (const confirmacion of datos) {
        const [fila] = await tx.execute<{ error: string | null }>(sql`
          select private.guardar_confirmacion_feriado(${confirmacion.empleadoId}::bigint,
            ${confirmacion.calendarioId}::bigint,
            ${JSON.stringify(confirmacion.tramos)}::text::jsonb,
            ${confirmacion.motivo}) as error`);
        if (!fila) throw new Error("No se obtuvo el resultado de la confirmación masiva.");
        if (fila.error) throw new DomainError(fila.error);
      }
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
  paga_si_no_trabaja?: boolean | null;
}): ResultadoGuardadoDiaMcp {
  if (fila.id === null || !fila.fecha || !fila.nombre || !fila.tipo) {
    throw new Error("La escritura MCP del calendario no devolvió el día guardado.");
  }
  return {
    id: Number(fila.id),
    fecha: fila.fecha instanceof Date ? fila.fecha.toISOString().slice(0, 10) : String(fila.fecha),
    nombre: fila.nombre,
    tipo: fila.tipo === "DIA_NO_LABORABLE" ? "DIA_NO_LABORABLE" : "FERIADO_NACIONAL",
    pagaSiNoTrabaja: fila.paga_si_no_trabaja === true,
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
  pagaSiNoTrabaja?: boolean;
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
