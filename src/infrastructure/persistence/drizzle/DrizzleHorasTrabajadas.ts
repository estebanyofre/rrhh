import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type {
  FilaHorasPeriodo, FranjaNocturnaVigenteEnFecha, LectorHorasTrabajadas, RegistroHorasTrabajadas,
  RegistroHorasTrabajadasMcp, ResultadoCargaHorasMcp,
} from "@/application/liquidacion/HorasTrabajadas";
import type { DiaCalendarioVista } from "@/application/liquidacion/CalendarioFeriados";
import type { TramoEfectivo } from "@/domain/liquidacion/CalendarioFeriados";
import type { RecargoHorasNuevo } from "@/domain/liquidacion/RecargosHoras";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpresaId, EmpleadoId } from "@/domain/shared/Ids";
import type { VigenciaHorario } from "@/domain/personal/Horario";

/**
 * Persistencia de UC-29 v2 y UC-43: los datos del período salen de una
 * función `private` con alcance (un jefe, su unidad), los recargos vigentes
 * de otra, y la carga se confirma o corrige con motivo y auditoría.
 */
export class DrizzleHorasTrabajadas implements LectorHorasTrabajadas, RegistroHorasTrabajadas, RegistroHorasTrabajadasMcp {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async datosPeriodo(actor: ContextoUsuario, anio: number, mes: number): Promise<readonly FilaHorasPeriodo[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: FilaHorasPeriodo[] | null }>(sql`
        select private.datos_horas_periodo(${anio}::int, ${mes}::int) as datos`);
      return fila?.datos ?? [];
    });
  }

  async horariosDeEmpleado(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<readonly VigenciaHorario[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: readonly VigenciaHorario[] | null }>(sql`
        select private.horarios_de_empleado(${empleadoId}::bigint) as datos`);
      return fila?.datos ?? [];
    });
  }

  async recargosVigentes(actor: ContextoUsuario, empresaId: number): Promise<readonly { tipo: "HABIL" | "SABADO" | "DOMINGO" | "FERIADO"; milesimas: number }[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: { tipo: "HABIL" | "SABADO" | "DOMINGO" | "FERIADO"; milesimas: number }[] | null }>(sql`
        select private.recargos_vigentes(${empresaId}::bigint) as datos`);
      return fila?.datos ?? [];
    });
  }

  /**
   * TK-68 · RN-LIQ-49: resuelve la franja configurada vigente en cada fecha
   * con el contrato de consumo `franja_nocturna_categoria_vigente`
   * (NULL = sin configuración, rige la legal y la fecha no vuelve en la
   * lista). Esa función no verifica permiso por diseño: quien calcula
   * aporta el suyo —el caso de uso ya exigió `horas:cargar`— y el alcance,
   * porque la categoría llega de la fila en alcance de `datosPeriodo`.
   */
  async franjasNocturnasVigentes(
    actor: ContextoUsuario, categoriaId: number, fechas: readonly string[],
  ): Promise<readonly FranjaNocturnaVigenteEnFecha[]> {
    if (fechas.length === 0) return [];
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const vigentes: FranjaNocturnaVigenteEnFecha[] = [];
      for (const fecha of fechas) {
        const [fila] = await tx.execute<{ datos: { desdeMinutos: number; hastaMinutos: number } | null }>(sql`
          select private.franja_nocturna_categoria_vigente(${categoriaId}::bigint, ${fecha}::date) as datos`);
        if (fila?.datos) {
          vigentes.push({
            fecha,
            desdeMinutos: Number(fila.datos.desdeMinutos),
            hastaMinutos: Number(fila.datos.hastaMinutos),
          });
        }
      }
      return vigentes;
    });
  }

  /**
   * TK-68 · RN-LIQ-47: calendario de la empresa activa en el rango
   * (`private.calendario_empresa_en_rango`). La función no exige el permiso
   * de feriados: el llamador aporta `horas:cargar` y el alcance (la fila del
   * detalle ya está en alcance); solo resuelve la empresa activa.
   */
  async calendarioEmpresa(
    actor: ContextoUsuario, desde: string, hasta: string,
  ): Promise<readonly DiaCalendarioVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: DiaCalendarioPlano[] | null }>(sql`
        select private.calendario_empresa_en_rango(${desde}::date, ${hasta}::date) as datos`);
      return (fila?.datos ?? []).map((dia) => ({
        id: Number(dia.id),
        fecha: String(dia.fecha),
        nombre: dia.nombre,
        tipo: dia.tipo === "DIA_NO_LABORABLE" ? "DIA_NO_LABORABLE" as const : "FERIADO_NACIONAL" as const,
        pagaSiNoTrabaja: dia.pagaSiNoTrabaja === true,
      }));
    });
  }

  /**
   * TK-68 · RN-LIQ-48: tramos confirmados de un empleado en un feriado
   * nacional (`private.consultar_confirmacion_feriado`): `null` sin fila
   * guardada («sin confirmar») y `[]` confirmado sin trabajo. La SQL exige
   * `feriados:administrar`; el caso de uso solo la llama con ese permiso,
   * porque sin él el `null` sería indistinguible de un pendiente.
   */
  async confirmacionFeriado(
    actor: ContextoUsuario, empleadoId: EmpleadoId, calendarioId: number,
  ): Promise<readonly TramoEfectivo[] | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: { tramos: { desde: number; hasta: number }[] | null } | null }>(sql`
        select private.consultar_confirmacion_feriado(${empleadoId}::bigint, ${calendarioId}::bigint) as datos`);
      if (!fila?.datos) return null;
      return (fila.datos.tramos ?? []).map((tramo) => ({
        desde: Number(tramo.desde), hasta: Number(tramo.hasta),
      }));
    });
  }

  async guardar(
    actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number, horas: number, motivo: string,
  ): Promise<void> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_carga_horas(${empleadoId}::bigint, ${anio}::int, ${mes}::int,
          ${horas}::numeric, ${motivo}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la carga de horas.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async guardarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId,
    anio: number, mes: number, horas: number, motivo: string,
  ): Promise<ResultadoCargaHorasMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        empleado_id: number | string | null; anio: number | null; mes: number | null;
        horas: number | string | null;
      }>(sql`
        select * from private.guardar_carga_horas_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${empleadoId}::bigint, ${anio}::int, ${mes}::int,
          ${horas}::numeric, ${motivo}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la carga MCP de horas.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null || fila.empleado_id === null || fila.anio === null || fila.mes === null || fila.horas === null) {
        throw new Error("La carga MCP de horas no devolvió el período guardado.");
      }
      return {
        id: Number(fila.id),
        empleadoId: Number(fila.empleado_id) as EmpleadoId,
        anio: Number(fila.anio),
        mes: Number(fila.mes),
        horas: Number(fila.horas),
        repetida: fila.repetida === true,
      };
    });
  }
}

interface DiaCalendarioPlano {
  id: number;
  fecha: string;
  nombre: string;
  tipo: string;
  pagaSiNoTrabaja?: boolean;
}

/** UC-43: persistencia de recargos con vigencia. */
export class DrizzleRecargosHoras {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async guardar(actor: ContextoUsuario, datos: RecargoHorasNuevo): Promise<void> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.guardar_recargo_horas(${datos.empresaId}::bigint, ${datos.tipo},
          ${datos.milesimas}::int, ${datos.vigenteDesde}::date, ${datos.motivo ?? null}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado del recargo.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultar(actor: ContextoUsuario, empresaId: EmpresaId): Promise<readonly RecargoHorasNuevo[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: { tipo: RecargoHorasNuevo["tipo"]; milesimas: number; vigenteDesde: string }[] | null }>(sql`
        select private.recargos_vigentes(${empresaId}::bigint) as datos`);
      return (fila?.datos ?? []).map((recargo) => ({
        empresaId,
        tipo: recargo.tipo,
        milesimas: recargo.milesimas,
        vigenteDesde: recargo.vigenteDesde,
      }));
    });
  }
}
