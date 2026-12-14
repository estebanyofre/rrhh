import { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { FaltaDelMes } from "@/application/disciplina/FaltaDelMes";
import type { CalendarioVacacionesVista } from "@/application/vacaciones/ConsultarCalendarioVacaciones";
import type { VacacionesEmpleadoVista } from "@/application/vacaciones/ConsultarVacacionesEmpleado";
import type {
  PestaniaRevision,
  SolicitudRevisionVista,
} from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import { esFechaCalendarioValida } from "@/domain/liquidacion/SeleccionVigenciasLiquidacion";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type EmpleadoId, type IdDe } from "@/domain/shared/Ids";
import type { RegistrarLecturaMcp } from "./registrarLecturaMcp";

/**
 * TK-89 · lecturas MCP de disciplina y vacaciones (matriz TK-85).
 *
 * Solo lectura: faltas del mes y del legajo, sanciones visibles, saldos y
 * solicitudes de un empleado, calendario de vacaciones y cola de revisión.
 * Cada herramienta vuelve a pedir el caso de uso del contenedor, que exige el
 * permiso vigente y resuelve el alcance en SQL; `autorizada` solo anuncia en
 * el catálogo lo que el actor efectivo puede ejercer. Las salidas son
 * proyecciones mínimas: sin motivos ni comentarios de texto libre, sin
 * diagnósticos, sin archivos y sin datos de pago. Las listas se paginan y el
 * calendario se acota a un trimestre, igual que la ventana de UC-27.
 */

export interface RegistroDisciplinaLegajoFuente {
  readonly id: string;
  readonly titulo: string;
  readonly desde: string;
  readonly hasta: string;
  readonly estado: string;
  readonly nivel?: string;
}

export interface SancionFuente {
  readonly id: string;
  readonly empleado: string;
  /** Motivo breve cargado en la web: llega de la fuente y nunca se proyecta. */
  readonly titulo: string;
  readonly nivel: string;
  readonly aplicacion: string;
  readonly vencimiento: string;
  readonly estado: string;
}

export interface ConsultaSancionesFuente {
  readonly empleados: readonly { readonly id: string; readonly nombre: string }[];
  readonly niveles: readonly { readonly id: string; readonly nombre: string }[];
  readonly sanciones: readonly SancionFuente[];
}

/**
 * Espejo de la superficie del contenedor (`disciplina.*` y `vacaciones.*`):
 * el cableado pasa esas mismas funciones sin importar el contenedor acá.
 */
export interface DependenciasDisciplinaVacacionesMcp {
  readonly disciplina: {
    readonly listarFaltasMes: (actor: ContextoUsuario, inicio: string) => Promise<readonly FaltaDelMes[]>;
    readonly consultarLegajo: (
      actor: ContextoUsuario,
      empleado: EmpleadoId,
      seccion: "faltas" | "sanciones",
    ) => Promise<readonly RegistroDisciplinaLegajoFuente[] | null>;
    readonly consultarSanciones: (actor: ContextoUsuario) => Promise<ConsultaSancionesFuente>;
    readonly opcionesRegistrarFalta: (actor: ContextoUsuario) => Promise<{
      readonly empleados: readonly { readonly id: string; readonly nombre: string }[];
      readonly tipos: readonly { readonly id: string; readonly nombre: string }[];
    }>;
  };
  readonly vacaciones: {
    readonly consultarVacacionesEmpleado: (
      actor: ContextoUsuario,
      objetivo: EmpleadoId | null,
    ) => Promise<VacacionesEmpleadoVista | null>;
    readonly consultarCalendario: (
      actor: ContextoUsuario,
      desde: string,
      hasta: string,
      unidadId: IdDe<"UnidadNegocio"> | null,
    ) => Promise<CalendarioVacacionesVista | null>;
    readonly consultarSolicitudesRevision: (
      actor: ContextoUsuario,
      pestania: PestaniaRevision,
    ) => Promise<readonly SolicitudRevisionVista[]>;
  };
}

export const LIMITE_POR_DEFECTO_LECTURAS_DISCIPLINA_VACACIONES = 50;
export const LIMITE_MAXIMO_LECTURAS_DISCIPLINA_VACACIONES = 100;
/** UC-27: el rango del calendario solo es válido dentro de un trimestre (92 días). */
export const DIAS_MAXIMOS_CALENDARIO_VACACIONES = 92;

const DIA_MS = 86_400_000;
const MES_ISO = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;

const limiteEntrada = z
  .number()
  .int()
  .min(1)
  .max(LIMITE_MAXIMO_LECTURAS_DISCIPLINA_VACACIONES)
  .optional()
  .describe(
    `Cantidad máxima de registros a devolver (entre 1 y ${LIMITE_MAXIMO_LECTURAS_DISCIPLINA_VACACIONES}; por defecto, ${LIMITE_POR_DEFECTO_LECTURAS_DISCIPLINA_VACACIONES}).`,
  );
const desplazamientoEntrada = z
  .number()
  .int()
  .min(0)
  .optional()
  .describe("Cantidad de registros a saltear antes de la página pedida (por defecto, 0).");

function normalizarPagina(entrada: { readonly limite?: number; readonly desplazamiento?: number }): {
  limite: number;
  desplazamiento: number;
} {
  const limiteCrudo = entrada.limite;
  const limite = limiteCrudo === undefined || !Number.isFinite(limiteCrudo)
    ? LIMITE_POR_DEFECTO_LECTURAS_DISCIPLINA_VACACIONES
    : Math.min(LIMITE_MAXIMO_LECTURAS_DISCIPLINA_VACACIONES, Math.max(1, Math.trunc(limiteCrudo)));
  const desplazamientoCrudo = entrada.desplazamiento;
  const desplazamiento = desplazamientoCrudo === undefined || !Number.isFinite(desplazamientoCrudo)
    ? 0
    : Math.max(0, Math.trunc(desplazamientoCrudo));
  return { limite, desplazamiento };
}

function paginar<T>(
  items: readonly T[],
  limite: number,
  desplazamiento: number,
): { items: T[]; total: number; limite: number; desplazamiento: number } {
  return {
    items: items.slice(desplazamiento, desplazamiento + limite),
    total: items.length,
    limite,
    desplazamiento,
  };
}

export function registrarLecturasDisciplinaVacacionesMcp(
  registrar: RegistrarLecturaMcp,
  dependencias: DependenciasDisciplinaVacacionesMcp,
): void {
  registrar({
    nombre: "consultar_opciones_falta",
    titulo: "Consultar opciones de falta",
    descripcion:
      "Devuelve empleados elegibles y tipos de falta visibles para registrar una falta en la " +
      "empresa de la conexión MCP, solo ID y nombre. Requiere el permiso faltas:registrar.",
    entrada: z.object({ limite: limiteEntrada, desplazamiento: desplazamientoEntrada }),
    autorizada: (actor) => actor.permisos.has("faltas:registrar"),
    ejecutar: async (actor, entrada) => {
      const opciones = await dependencias.disciplina.opcionesRegistrarFalta(actor);
      const { limite, desplazamiento } = normalizarPagina(entrada);
      const empleados = paginar(opciones.empleados, limite, desplazamiento);
      const tipos = paginar(opciones.tipos, limite, desplazamiento);
      const referencia = (opcion: { readonly id: string; readonly nombre: string }) => ({
        id: Number(opcion.id), nombre: opcion.nombre,
      });
      return {
        empleados: empleados.items.map(referencia),
        tipos: tipos.items.map(referencia),
        totalEmpleados: empleados.total,
        totalTipos: tipos.total,
        limite,
        desplazamiento,
      };
    },
  });

  registrar({
    nombre: "consultar_faltas_del_mes",
    titulo: "Consultar faltas del mes",
    descripcion:
      "Lista las faltas de un mes (YYYY-MM) de la empresa de la conexión MCP que entran en el " +
      "alcance del usuario, con empleado, tipo, fechas y estado. No incluye motivos, archivos ni " +
      "datos de pago. Requiere el permiso disciplina:leer; el resultado se pagina con limite y desplazamiento.",
    entrada: z.object({
      mes: z
        .string()
        .regex(MES_ISO)
        .describe("Mes a consultar en formato YYYY-MM; la ventana es ese mes calendario."),
      limite: limiteEntrada,
      desplazamiento: desplazamientoEntrada,
    }),
    autorizada: (actor) => actor.permisos.has("disciplina:leer"),
    ejecutar: async (actor, entrada) => {
      if (!MES_ISO.test(entrada.mes)) {
        throw new DomainError("FAL-FECHAS-INVALIDAS", { mes: entrada.mes });
      }
      const { limite, desplazamiento } = normalizarPagina(entrada);
      const faltas = await dependencias.disciplina.listarFaltasMes(actor, `${entrada.mes}-01`);
      const pagina = paginar(
        faltas.map((falta) => ({
          id: falta.id,
          empleado: falta.nombre,
          tipo: falta.tipo,
          desde: falta.desde,
          hasta: falta.hasta,
          estado: falta.estado,
        })),
        limite,
        desplazamiento,
      );
      return { faltas: pagina.items, total: pagina.total, limite: pagina.limite, desplazamiento: pagina.desplazamiento };
    },
  });

  registrar({
    nombre: "consultar_disciplina_del_legajo",
    titulo: "Consultar disciplina del legajo",
    descripcion:
      "Lista las faltas o las sanciones de un empleado de la empresa de la conexión MCP dentro del " +
      "alcance del usuario. En sanciones no incluye el motivo breve. Requiere los permisos " +
      "disciplina:leer y personal:leer; el resultado se pagina con limite y desplazamiento.",
    entrada: z.object({
      empleadoId: z.number().int().positive().describe("ID del empleado del que se consultan los registros."),
      seccion: z.enum(["faltas", "sanciones"]).describe("Sección del legajo a consultar."),
      limite: limiteEntrada,
      desplazamiento: desplazamientoEntrada,
    }),
    autorizada: (actor) => actor.permisos.has("disciplina:leer") && actor.permisos.has("personal:leer"),
    ejecutar: async (actor, entrada) => {
      const { limite, desplazamiento } = normalizarPagina(entrada);
      const registros = await dependencias.disciplina.consultarLegajo(
        actor,
        idDe<"Empleado">(entrada.empleadoId),
        entrada.seccion,
      );
      const proyectados = (registros ?? []).map((registro) => entrada.seccion === "sanciones"
        ? {
            id: registro.id,
            ...(registro.nivel ? { nivel: registro.nivel } : {}),
            desde: registro.desde,
            hasta: registro.hasta,
            estado: registro.estado,
          }
        : {
            id: registro.id,
            tipo: registro.titulo,
            desde: registro.desde,
            hasta: registro.hasta,
            estado: registro.estado,
          });
      const pagina = paginar(proyectados, limite, desplazamiento);
      return { registros: pagina.items, total: pagina.total, limite: pagina.limite, desplazamiento: pagina.desplazamiento };
    },
  });

  registrar({
    nombre: "consultar_sanciones",
    titulo: "Consultar sanciones",
    descripcion:
      "Lista las sanciones visibles en el alcance del usuario de la empresa de la conexión MCP, con " +
      "empleado, nivel, aplicación, vencimiento y estado, sin el motivo breve. Opcionalmente filtra " +
      "por estado. Requiere el permiso disciplina:leer; el resultado se pagina con limite y desplazamiento.",
    entrada: z.object({
      estado: z
        .enum(["VIGENTE", "VENCIDA", "ANULADA"])
        .optional()
        .describe("Estado a filtrar; omitido devuelve todos los estados visibles."),
      limite: limiteEntrada,
      desplazamiento: desplazamientoEntrada,
    }),
    autorizada: (actor) => actor.permisos.has("disciplina:leer"),
    ejecutar: async (actor, entrada) => {
      const { limite, desplazamiento } = normalizarPagina(entrada);
      const consulta = await dependencias.disciplina.consultarSanciones(actor);
      const visibles = entrada.estado
        ? consulta.sanciones.filter((sancion) => sancion.estado === entrada.estado)
        : consulta.sanciones;
      const pagina = paginar(
        visibles.map((sancion) => ({
          id: sancion.id,
          empleado: sancion.empleado,
          nivel: sancion.nivel,
          aplicacion: sancion.aplicacion,
          vencimiento: sancion.vencimiento,
          estado: sancion.estado,
        })),
        limite,
        desplazamiento,
      );
      return { sanciones: pagina.items, total: pagina.total, limite: pagina.limite, desplazamiento: pagina.desplazamiento };
    },
  });

  registrar({
    nombre: "consultar_vacaciones_empleado",
    titulo: "Consultar vacaciones del empleado",
    descripcion:
      "Consulta los saldos por período y las solicitudes de vacaciones de un empleado de la empresa " +
      "de la conexión MCP dentro del alcance del usuario; sin empleadoId devuelve los del propio " +
      "usuario. No incluye comentarios de texto libre ni datos de pago. Requiere el permiso " +
      "vacaciones:solicitar o vacaciones:aprobar; las solicitudes se paginan con limite y desplazamiento.",
    entrada: z.object({
      empleadoId: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("ID del empleado a consultar; omitido consulta el legajo del propio usuario."),
      limite: limiteEntrada,
      desplazamiento: desplazamientoEntrada,
    }),
    autorizada: (actor) => actor.permisos.has("vacaciones:solicitar") || actor.permisos.has("vacaciones:aprobar"),
    ejecutar: async (actor, entrada) => {
      const { limite, desplazamiento } = normalizarPagina(entrada);
      const vista = await dependencias.vacaciones.consultarVacacionesEmpleado(
        actor,
        entrada.empleadoId === undefined ? null : idDe<"Empleado">(entrada.empleadoId),
      );
      if (!vista) {
        return { empleado: null, saldos: [], solicitudes: [], totalSolicitudes: 0, limite, desplazamiento };
      }
      const pagina = paginar(
        vista.solicitudes.map((solicitud) => ({
          id: solicitud.id,
          anioPeriodo: solicitud.anioPeriodo,
          desde: solicitud.desde,
          hasta: solicitud.hasta,
          dias: solicitud.dias,
          estado: solicitud.estado,
        })),
        limite,
        desplazamiento,
      );
      return {
        empleado: {
          id: Number(vista.empleado.id),
          legajo: vista.empleado.legajo,
          apellido: vista.empleado.apellido,
          nombres: vista.empleado.nombres,
        },
        saldos: vista.saldos.map((saldo) => ({
          anioPeriodo: saldo.anioPeriodo,
          diasCorresponden: saldo.diasCorresponden,
          diasUsados: saldo.diasUsados,
          diasPendientes: saldo.diasPendientes,
          disponible: saldo.disponible,
        })),
        solicitudes: pagina.items,
        totalSolicitudes: pagina.total,
        limite: pagina.limite,
        desplazamiento: pagina.desplazamiento,
      };
    },
  });

  registrar({
    nombre: "consultar_calendario_vacaciones",
    titulo: "Consultar calendario de vacaciones",
    descripcion:
      "Lista las solicitudes de vacaciones que se solapan con un rango de fechas ISO inclusivas " +
      "(desde y hasta, YYYY-MM-DD) de hasta 92 días, opcionalmente filtradas por unidad de negocio, " +
      "dentro del alcance del usuario, junto con la cantidad de ausentes por día. Requiere el permiso " +
      "vacaciones:leer; las solicitudes se paginan con limite y desplazamiento.",
    entrada: z.object({
      desde: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .describe("Primera fecha del rango inclusivo, en formato ISO YYYY-MM-DD."),
      hasta: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .describe("Última fecha del rango inclusivo, en formato ISO YYYY-MM-DD."),
      unidadId: z.number().int().positive().optional().describe("ID de la unidad de negocio a filtrar."),
      limite: limiteEntrada,
      desplazamiento: desplazamientoEntrada,
    }),
    autorizada: (actor) => actor.permisos.has("vacaciones:leer"),
    ejecutar: async (actor, entrada) => {
      const { limite, desplazamiento } = normalizarPagina(entrada);
      const diasEntreExtremos = Math.round(
        (Date.parse(`${entrada.hasta}T00:00:00Z`) - Date.parse(`${entrada.desde}T00:00:00Z`)) / DIA_MS,
      ) + 1;
      if (
        !esFechaCalendarioValida(entrada.desde)
        || !esFechaCalendarioValida(entrada.hasta)
        || entrada.hasta < entrada.desde
        || !(diasEntreExtremos >= 1)
        || diasEntreExtremos > DIAS_MAXIMOS_CALENDARIO_VACACIONES
      ) {
        throw new DomainError("VAC-FECHAS-INVALIDAS", { desde: entrada.desde, hasta: entrada.hasta });
      }
      const vista = await dependencias.vacaciones.consultarCalendario(
        actor,
        entrada.desde,
        entrada.hasta,
        entrada.unidadId === undefined ? null : idDe<"UnidadNegocio">(entrada.unidadId),
      );
      if (!vista) {
        return { solicitudes: [], totalSolicitudes: 0, limite, desplazamiento, ausenciasPorDia: [] };
      }
      const pagina = paginar(
        vista.solicitudes.map((solicitud) => ({
          id: solicitud.id,
          empleadoId: solicitud.empleadoId,
          legajo: solicitud.legajo,
          apellido: solicitud.apellido,
          nombres: solicitud.nombres,
          desde: solicitud.desde,
          hasta: solicitud.hasta,
          dias: solicitud.dias,
          estado: solicitud.estado,
          anioPeriodo: solicitud.anioPeriodo,
        })),
        limite,
        desplazamiento,
      );
      return {
        solicitudes: pagina.items,
        totalSolicitudes: pagina.total,
        limite: pagina.limite,
        desplazamiento: pagina.desplazamiento,
        ausenciasPorDia: vista.ausenciasPorDia.map((dia) => ({ fecha: dia.fecha, cantidad: dia.cantidad })),
      };
    },
  });

  registrar({
    nombre: "consultar_solicitudes_revision_vacaciones",
    titulo: "Consultar solicitudes de vacaciones en revisión",
    descripcion:
      "Lista la cola de revisión de solicitudes de vacaciones de la empresa de la conexión MCP dentro " +
      "del alcance del aprobador, según la pestaña pedida (pendientes, aprobadas o historial), sin " +
      "comentarios ni motivos de rechazo de texto libre. Requiere el permiso vacaciones:aprobar; el " +
      "resultado se pagina con limite y desplazamiento.",
    entrada: z.object({
      pestania: z
        .enum(["pendientes", "aprobadas", "historial"])
        .describe("Pestaña de revisión a consultar."),
      limite: limiteEntrada,
      desplazamiento: desplazamientoEntrada,
    }),
    autorizada: (actor) => actor.permisos.has("vacaciones:aprobar"),
    ejecutar: async (actor, entrada) => {
      const { limite, desplazamiento } = normalizarPagina(entrada);
      const solicitudes = await dependencias.vacaciones.consultarSolicitudesRevision(actor, entrada.pestania);
      const pagina = paginar(
        solicitudes.map((solicitud) => ({
          id: solicitud.id,
          empleadoId: solicitud.empleadoId,
          legajo: solicitud.legajo,
          apellido: solicitud.apellido,
          nombres: solicitud.nombres,
          unidad: solicitud.unidad,
          anioPeriodo: solicitud.anioPeriodo,
          desde: solicitud.desde,
          hasta: solicitud.hasta,
          dias: solicitud.dias,
          estado: solicitud.estado,
        })),
        limite,
        desplazamiento,
      );
      return { solicitudes: pagina.items, total: pagina.total, limite: pagina.limite, desplazamiento: pagina.desplazamiento };
    },
  });
}
