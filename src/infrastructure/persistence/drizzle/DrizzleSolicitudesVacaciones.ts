import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type EmpleadoId } from "@/domain/shared/Ids";
import type {
  DatosSolicitudVacaciones, ResultadoSolicitudVacacionesMcp,
} from "@/application/vacaciones/SolicitarVacaciones";
import type { VacacionesEmpleadoVista } from "@/application/vacaciones/ConsultarVacacionesEmpleado";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type {
  DestinatarioSolicitudVacaciones, PestaniaRevision,
  ResultadoCancelacionVacacionesMcp, ResultadoResolucionVacacionesMcpInterno,
  SolicitudRevisionVista, SolicitudVacacionesId,
} from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import { evaluarCoberturaSolicitud, textoAdvertenciaCobertura } from "@/application/vacaciones/AdvertenciaCobertura";
import type { EvaluarCoberturaSolicitud } from "@/application/vacaciones/AdvertenciaCobertura";
import type { CalendarioVacacionesVista } from "@/application/vacaciones/ConsultarCalendarioVacaciones";
import type {
  NovedadInicioVacaciones, RangoNovedadesInicio,
} from "@/application/vacaciones/ConsultarNovedadesInicio";
import type { IdDe as IdDeTipo } from "@/domain/shared/Ids";
import type { VigenciaHorario } from "@/domain/personal/Horario";

type TxDrizzle = Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0];

interface InicioOperacionMcp {
  [clave: string]: unknown;
  error: string | null;
  operacion_id: number | string | null;
  repetida: boolean;
  resultado_id: number | string | null;
  resultado: Record<string, unknown> | null;
  usuario_id: string | null;
  empresa_id: number | string | null;
}

interface DatosVacaciones {
  empleado: { id: number; legajo: string; apellido: string; nombres: string };
  saldos: VacacionesEmpleadoVista["saldos"][number][];
  solicitudes: VacacionesEmpleadoVista["solicitudes"][number][];
}

/** Formato plano que devuelven las funciones private.datos_cobertura_*. */
interface DatosCoberturaPlano {
  solicitud?: { empleadoId: number; fechaDesde: string; fechaHasta: string };
  grupos: { grupoId: number; nombre: string; minimo: number }[] | null;
  integrantes: { grupoId: number; empleadoId: number; fechaIngreso: string; fechaEgreso: string | null }[] | null;
  aprobadas: { empleadoId: number; fechaDesde: string; fechaHasta: string }[] | null;
  pendientes: { empleadoId: number; fechaDesde: string; fechaHasta: string }[] | null;
}

/** UC-24: alta de solicitudes y consulta de saldos/solicitudes de un empleado. */
export class DrizzleSolicitudesVacaciones {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  /** TK-71 · UC-84 (RN-VAC-18): inicios de goce aprobados en el período. */
  async consultarNovedadesInicio(
    actor: ContextoUsuario, rango: RangoNovedadesInicio,
  ): Promise<readonly NovedadInicioVacaciones[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ novedades: NovedadInicioVacaciones[] | null }>(sql`
        select private.novedades_inicio_vacaciones(${rango.desde}::date, ${rango.hasta}::date) as novedades
      `);
      return fila?.novedades ?? [];
    });
  }

  async solicitar(actor: ContextoUsuario, datos: DatosSolicitudVacaciones & { dias: number }): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.solicitar_vacaciones(${datos.empleadoId}::bigint, ${datos.anioPeriodo}::integer,
          ${datos.desde}::date, ${datos.hasta}::date, ${datos.comentario}, ${datos.excepcion ?? null}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la solicitud de vacaciones.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  /**
   * UC-24 (M3.1 · RN-VAC-15): preview de la advertencia al elegir fechas.
   * Lee los datos de cobertura SIN bloquear (no guarda nada).
   */
  async consultarAdvertencia(
    actor: ContextoUsuario, empleadoId: EmpleadoId, desde: string, hasta: string,
  ): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [plano] = await tx.execute<{ datos: DatosCoberturaPlano | null }>(sql`
        select private.datos_cobertura_solicitud(${empleadoId}::bigint,
          ${desde}::date, ${hasta}::date) as datos`);
      const advertencias = await this.evaluar(tx, plano?.datos ?? null, empleadoId, desde, hasta, evaluarCoberturaSolicitud);
      return textoAdvertenciaCobertura(advertencias);
    });
  }

  /**
   * M3.1 · RN-VAC-15 (UC-24): en una sola transacción bloquea los grupos del
   * empleado, lee los datos de cobertura, calcula la advertencia y recién
   * entonces guarda la solicitud. La advertencia nunca bloquea (ADR 0012);
   * los errores de saldo/solapamiento siguen propagando.
   */
  async solicitarConCobertura(
    actor: ContextoUsuario, datos: DatosSolicitudVacaciones & { dias: number },
    evaluar: EvaluarCoberturaSolicitud,
  ): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      // Serializa decisiones simultáneas sobre los mismos grupos.
      await tx.execute(sql`select private.bloquear_grupos_de(${datos.empleadoId}::bigint)`);
      const [plano] = await tx.execute<{ datos: DatosCoberturaPlano | null }>(sql`
        select private.datos_cobertura_solicitud(${datos.empleadoId}::bigint,
          ${datos.desde}::date, ${datos.hasta}::date) as datos`);
      const advertencias = await this.evaluar(tx, plano?.datos ?? null, datos.empleadoId, datos.desde, datos.hasta, evaluar);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.solicitar_vacaciones(${datos.empleadoId}::bigint, ${datos.anioPeriodo}::integer,
          ${datos.desde}::date, ${datos.hasta}::date, ${datos.comentario}, ${datos.excepcion ?? null}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la solicitud de vacaciones.");
      if (fila.error) throw new DomainError(fila.error);
      return textoAdvertenciaCobertura(advertencias);
    });
  }

  /**
   * M3.1 · RN-VAC-15 (UC-25): la función private.datos_cobertura_aprobacion
   * bloquea los grupos afectados (FOR UPDATE) para serializar aprobaciones
   * simultáneas; la advertencia se calcula antes de aprobar, en la misma
   * transacción, y se devuelve sin bloquear la decisión.
   */
  async aprobarConCobertura(
    actor: ContextoUsuario, solicitud: SolicitudVacacionesId,
    evaluar: EvaluarCoberturaSolicitud, aviso?: { fecha: string; medio: string },
  ): Promise<{ advertencia: string | null; destinatario: DestinatarioSolicitudVacaciones | null }> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [plano] = await tx.execute<{ datos: DatosCoberturaPlano | null }>(sql`
        select private.datos_cobertura_aprobacion(${solicitud}::bigint) as datos`);
      const datosSolicitud = plano?.datos?.solicitud;
      const advertencias = datosSolicitud
        ? await this.evaluar(tx, plano?.datos ?? null, idDe<"Empleado">(Number(datosSolicitud.empleadoId)),
            String(datosSolicitud.fechaDesde), String(datosSolicitud.fechaHasta), evaluar)
        : [];
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.aprobar_solicitud_vacaciones(${solicitud}::bigint,
          ${aviso?.fecha ?? null}::date, ${aviso?.medio ?? null}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la resolución.");
      if (fila.error) throw new DomainError(fila.error);
      const [destino] = await tx.execute<{ datos: DestinatarioSolicitudVacaciones | null }>(sql`
        select private.destinatario_solicitud_vacaciones(${solicitud}::bigint) as datos
      `);
      return {
        advertencia: textoAdvertenciaCobertura(advertencias),
        destinatario: destino?.datos ?? null,
      };
    });
  }

  /** Arma los datos crudos (ids/fechas, sin nombres de terceros) y evalúa. */
  private async evaluar(
    tx: Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0],
    plano: DatosCoberturaPlano | null,
    solicitante: EmpleadoId, desde: string, hasta: string,
    evaluar: EvaluarCoberturaSolicitud,
  ) {
    const grupos = (plano?.grupos ?? []).map((g) => ({
      nombre: String(g.nombre), minimo: Number(g.minimo),
      integrantes: (plano?.integrantes ?? [])
        .filter((i) => Number(i.grupoId) === Number(g.grupoId))
        .map((i) => idDe<"Empleado">(Number(i.empleadoId))),
    }));
    const idsIntegrantes = [...new Set((plano?.integrantes ?? []).map((i) => Number(i.empleadoId)))];
    const horariosPorIntegrante = [] as { empleadoId: EmpleadoId; vigencias: readonly VigenciaHorario[] }[];
    for (const id of idsIntegrantes) {
      const [fila] = await tx.execute<{ datos: readonly VigenciaHorario[] | null }>(sql`
        select private.horarios_de_empleado(${id}::bigint) as datos`);
      horariosPorIntegrante.push({ empleadoId: idDe<"Empleado">(id), vigencias: fila?.datos ?? [] });
    }
    const aRango = (rango: { empleadoId: number; fechaDesde: string; fechaHasta: string }) => ({
      empleadoId: idDe<"Empleado">(Number(rango.empleadoId)),
      fechaDesde: String(rango.fechaDesde), fechaHasta: String(rango.fechaHasta),
    });
    return evaluar({
      solicitante,
      desde: String(desde), hasta: String(hasta),
      grupos,
      horariosPorIntegrante,
      aprobadas: (plano?.aprobadas ?? []).map(aRango),
      pendientes: (plano?.pendientes ?? []).map(aRango),
    });
  }

  async aprobar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId, aviso?: { fecha: string; medio: string }): Promise<DestinatarioSolicitudVacaciones | null> {
    return this.resolverConDestinatario(actor, solicitud,
      sql`select private.aprobar_solicitud_vacaciones(${solicitud}::bigint,
        ${aviso?.fecha ?? null}::date, ${aviso?.medio ?? null}) as error`);
  }

  async rechazar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId, motivo: string): Promise<DestinatarioSolicitudVacaciones | null> {
    return this.resolverConDestinatario(actor, solicitud,
      sql`select private.rechazar_solicitud_vacaciones(${solicitud}::bigint, ${motivo}) as error`);
  }

  private async resolverConDestinatario(
    actor: ContextoUsuario, solicitud: SolicitudVacacionesId, consulta: ReturnType<typeof sql>,
  ): Promise<DestinatarioSolicitudVacaciones | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(consulta);
      if (!fila) throw new Error("No se obtuvo el resultado de la resolución.");
      if (fila.error) throw new DomainError(fila.error);
      const [destino] = await tx.execute<{ datos: DestinatarioSolicitudVacaciones | null }>(sql`
        select private.destinatario_solicitud_vacaciones(${solicitud}::bigint) as datos
      `);
      return destino?.datos ?? null;
    });
  }

  async cancelar(actor: ContextoUsuario, solicitud: SolicitudVacacionesId, comentario: string | null): Promise<void> {
    await this.ejecutar(actor, sql`select private.cancelar_solicitud_vacaciones(${solicitud}::bigint, ${comentario}) as error`);
  }

  async cancelarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId,
    comentario: string | null,
  ): Promise<ResultadoCancelacionVacacionesMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{
        error: string | null; id: number | string | null; repetida: boolean;
        empleado_id: number | string | null; estado: string | null;
      }>(sql`
        select * from private.cancelar_solicitud_vacaciones_mcp(
          ${sello.conexionId}::bigint, ${sello.claveIdempotencia}, ${sello.huellaPayload},
          ${sello.correlacion}::uuid, ${solicitud}::bigint, ${comentario}
        )`);
      if (!fila) throw new Error("No se obtuvo el resultado de la cancelación MCP de vacaciones.");
      if (fila.error) throw new DomainError(fila.error);
      if (fila.id === null || fila.empleado_id === null || !fila.estado) {
        throw new Error("La cancelación MCP de vacaciones no devolvió el estado guardado.");
      }
      return {
        id: Number(fila.id),
        empleadoId: idDe<"Empleado">(Number(fila.empleado_id)),
        estado: fila.estado,
        repetida: fila.repetida === true,
      };
    });
  }

  async solicitarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp,
    datos: DatosSolicitudVacaciones & { dias: number },
    evaluar: EvaluarCoberturaSolicitud,
  ): Promise<ResultadoSolicitudVacacionesMcp> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const inicio = await this.iniciarOperacion(tx, sello, "solicitar_vacaciones", "vacaciones:solicitar");
      if (inicio.error) throw new DomainError(inicio.error);
      if (inicio.repetida) return resultadoSolicitudRepetido(inicio.resultado);
      if (inicio.operacion_id === null) throw new Error("La solicitud MCP no reclamó la operación.");

      await tx.execute(sql`select private.bloquear_grupos_de(${datos.empleadoId}::bigint)`);
      const [plano] = await tx.execute<{ datos: DatosCoberturaPlano | null }>(sql`
        select private.datos_cobertura_solicitud(${datos.empleadoId}::bigint,
          ${datos.desde}::date, ${datos.hasta}::date) as datos`);
      const advertencias = await this.evaluar(tx, plano?.datos ?? null, datos.empleadoId, datos.desde, datos.hasta, evaluar);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.solicitar_vacaciones(${datos.empleadoId}::bigint, ${datos.anioPeriodo}::integer,
          ${datos.desde}::date, ${datos.hasta}::date, ${datos.comentario}, ${datos.excepcion ?? null}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la solicitud MCP de vacaciones.");
      if (fila.error) throw new DomainError(fila.error);

      const [guardada] = await tx.execute<{ id: number | string }>(sql`
        select id from private.solicitud_vacaciones_por_clave_natural(
          ${datos.empleadoId}::bigint, ${datos.anioPeriodo}::integer,
          ${datos.desde}::date, ${datos.hasta}::date)`);
      if (!guardada) throw new Error("La solicitud MCP no devolvió la solicitud guardada.");
      const resultado: Omit<ResultadoSolicitudVacacionesMcp, "repetida"> = {
        solicitudId: Number(guardada.id),
        empleadoId: datos.empleadoId,
        anioPeriodo: datos.anioPeriodo,
        desde: datos.desde,
        hasta: datos.hasta,
        dias: datos.dias,
        advertencia: textoAdvertenciaCobertura(advertencias),
      };
      await this.finalizarOperacion(tx, inicio.operacion_id, resultado.solicitudId, resultado, sello.correlacion);
      return { ...resultado, repetida: false };
    });
  }

  async resolverMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId,
    aprobar: boolean, motivo: string | null, evaluar: EvaluarCoberturaSolicitud,
  ): Promise<ResultadoResolucionVacacionesMcpInterno> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const inicio = await this.iniciarOperacion(
        tx, sello, aprobar ? "aprobar_solicitud_vacaciones" : "rechazar_solicitud_vacaciones", "vacaciones:aprobar",
      );
      if (inicio.error) throw new DomainError(inicio.error);
      if (inicio.repetida) {
        return { ...resultadoResolucionRepetido(inicio.resultado), destinatario: null };
      }
      if (inicio.operacion_id === null) throw new Error("La resolución MCP no reclamó la operación.");

      let advertencia: string | null = null;
      if (aprobar) {
        const [plano] = await tx.execute<{ datos: DatosCoberturaPlano | null }>(sql`
          select private.datos_cobertura_aprobacion(${solicitud}::bigint) as datos`);
        const datosSolicitud = plano?.datos?.solicitud;
        const advertencias = datosSolicitud
          ? await this.evaluar(tx, plano?.datos ?? null, idDe<"Empleado">(Number(datosSolicitud.empleadoId)),
              String(datosSolicitud.fechaDesde), String(datosSolicitud.fechaHasta), evaluar)
          : [];
        advertencia = textoAdvertenciaCobertura(advertencias);
      }
      const [fila] = await tx.execute<{ error: string | null }>(aprobar
        ? sql`select private.aprobar_solicitud_vacaciones(${solicitud}::bigint, null::date, null::text) as error`
        : sql`select private.rechazar_solicitud_vacaciones(${solicitud}::bigint, ${motivo}) as error`);
      if (!fila) throw new Error("No se obtuvo el resultado de la resolución MCP.");
      if (fila.error) throw new DomainError(fila.error);

      const [guardada] = await tx.execute<{ empleado_id: number | string; estado: string }>(sql`
        select empleado_id, estado from private.solicitud_vacaciones_resumen_mcp(${solicitud}::bigint)`);
      if (!guardada) throw new Error("La resolución MCP no devolvió la solicitud guardada.");
      const [destino] = await tx.execute<{ datos: DestinatarioSolicitudVacaciones | null }>(sql`
        select private.destinatario_solicitud_vacaciones(${solicitud}::bigint) as datos`);
      const resultado: Omit<ResultadoResolucionVacacionesMcpInterno, "repetida" | "destinatario"> = {
        solicitudId: Number(solicitud),
        empleadoId: idDe<"Empleado">(Number(guardada.empleado_id)),
        estado: guardada.estado,
        advertencia,
      };
      await this.finalizarOperacion(tx, inicio.operacion_id, resultado.solicitudId, resultado, sello.correlacion);
      return { ...resultado, destinatario: destino?.datos ?? null, repetida: false };
    });
  }

  private async iniciarOperacion(
    tx: TxDrizzle, sello: SelloEscrituraMcp, operacion: string, permiso: string,
  ): Promise<InicioOperacionMcp> {
    const [fila] = await tx.execute<InicioOperacionMcp>(sql`
      select * from private.iniciar_operacion_mcp(
        ${sello.conexionId}::bigint, ${operacion}, ${sello.claveIdempotencia},
        ${sello.huellaPayload}, ${sello.correlacion}::uuid, ${permiso}
      )`);
    if (!fila) throw new Error("No se obtuvo el inicio de la operación MCP.");
    return fila;
  }

  private async finalizarOperacion(
    tx: TxDrizzle, operacionId: number | string, resultadoId: number,
    resultado: Record<string, unknown>, correlacion: string,
  ): Promise<void> {
    const [fila] = await tx.execute<{ finalizada: boolean }>(sql`
      select private.finalizar_operacion_mcp(
        ${operacionId}::bigint, ${resultadoId}::bigint, ${JSON.stringify(resultado)}::jsonb,
        ${correlacion}::uuid
      ) as finalizada`);
    if (fila?.finalizada !== true) throw new Error("No se pudo completar la operación MCP.");
  }

  private async ejecutar(actor: ContextoUsuario, consulta: ReturnType<typeof sql>) {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(consulta);
      if (!fila) throw new Error("No se obtuvo el resultado de la operación.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async consultarRevision(actor: ContextoUsuario, pestania: PestaniaRevision): Promise<readonly SolicitudRevisionVista[]> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: SolicitudRevisionVista[] | null }>(sql`
        select private.solicitudes_en_revision(${pestania}) as datos
      `);
      return (fila?.datos ?? []).map((s) => ({
        id: Number(s.id), empleadoId: Number(s.empleadoId), legajo: String(s.legajo),
        apellido: String(s.apellido), nombres: String(s.nombres), unidad: String(s.unidad ?? ""),
        anioPeriodo: Number(s.anioPeriodo), desde: String(s.desde), hasta: String(s.hasta),
        dias: Number(s.dias), estado: String(s.estado),
        comentario: s.comentario ? String(s.comentario) : null,
        motivoRechazo: s.motivoRechazo ? String(s.motivoRechazo) : null,
      }));
    });
  }

  async consultarCalendario(
    actor: ContextoUsuario, desde: string, hasta: string, unidadId: IdDeTipo<"UnidadNegocio"> | null,
  ): Promise<CalendarioVacacionesVista | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: CalendarioVacacionesVista | null }>(sql`
        select private.calendario_vacaciones(${desde}::date, ${hasta}::date, ${unidadId}::bigint) as datos
      `);
      const datos = fila?.datos;
      if (!datos) return null;
      return {
        solicitudes: (datos.solicitudes ?? []).map((s) => ({
          id: Number(s.id), empleadoId: Number(s.empleadoId), legajo: String(s.legajo),
          apellido: String(s.apellido), nombres: String(s.nombres),
          desde: String(s.desde), hasta: String(s.hasta), dias: Number(s.dias),
          estado: String(s.estado), anioPeriodo: Number(s.anioPeriodo),
        })),
        ausenciasPorDia: (datos.ausenciasPorDia ?? []).map((d) => ({
          fecha: String(d.fecha), cantidad: Number(d.cantidad),
        })),
      };
    });
  }

  async consultar(actor: ContextoUsuario, objetivo: EmpleadoId | null): Promise<VacacionesEmpleadoVista | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: DatosVacaciones | null }>(sql`
        select private.vacaciones_para_solicitar(${objetivo}::bigint) as datos
      `);
      const datos = fila?.datos;
      if (!datos) return null;
      return {
        empleado: {
          id: idDe<"Empleado">(Number(datos.empleado.id)),
          legajo: datos.empleado.legajo,
          apellido: datos.empleado.apellido,
          nombres: datos.empleado.nombres,
        },
        saldos: datos.saldos.map((s) => ({
          anioPeriodo: Number(s.anioPeriodo), diasCorresponden: Number(s.diasCorresponden),
          diasUsados: Number(s.diasUsados), diasPendientes: Number(s.diasPendientes),
          disponible: Boolean(s.disponible),
        })),
        solicitudes: datos.solicitudes.map((s) => ({
          id: Number(s.id), anioPeriodo: Number(s.anioPeriodo),
          desde: String(s.desde), hasta: String(s.hasta), dias: Number(s.dias),
          estado: String(s.estado), comentario: s.comentario ? String(s.comentario) : null,
        })),
      };
    });
  }
}

function resultadoSolicitudRepetido(resultado: Record<string, unknown> | null): ResultadoSolicitudVacacionesMcp {
  if (!resultado) throw new Error("La repetición MCP de vacaciones no devolvió el resultado guardado.");
  return {
    solicitudId: Number(resultado.solicitudId),
    empleadoId: idDe<"Empleado">(Number(resultado.empleadoId)),
    anioPeriodo: Number(resultado.anioPeriodo),
    desde: String(resultado.desde),
    hasta: String(resultado.hasta),
    dias: Number(resultado.dias),
    advertencia: resultado.advertencia === null ? null : String(resultado.advertencia),
    repetida: true,
  };
}

function resultadoResolucionRepetido(
  resultado: Record<string, unknown> | null,
): Omit<ResultadoResolucionVacacionesMcpInterno, "destinatario"> {
  if (!resultado) throw new Error("La repetición MCP de la resolución no devolvió el resultado guardado.");
  return {
    solicitudId: Number(resultado.solicitudId),
    empleadoId: idDe<"Empleado">(Number(resultado.empleadoId)),
    estado: String(resultado.estado),
    advertencia: resultado.advertencia === null ? null : String(resultado.advertencia),
    repetida: true,
  };
}
