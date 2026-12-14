import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type {
  CorreccionDiaCalendario, DiaCalendarioNuevo, DiaCalendarioVista,
  ResultadoCorregidoDiaMcp, ResultadoEliminadoDiaMcp, ResultadoGuardadoDiaMcp,
} from "@/application/liquidacion/CalendarioFeriados";
import type {
  ResultadoCargaHorasMcp,
} from "@/application/liquidacion/HorasTrabajadas";
import type {
  ResultadoCargaHorasAdicionalesMcp,
} from "@/application/liquidacion/CargarHorasAdicionales";
import type {
  DatosRegistroFalta, ResultadoRegistroFaltaMcp,
} from "@/application/disciplina/RegistrarFalta";
import type {
  ResultadoRevisionFaltaMcp,
} from "@/application/disciplina/RevisarJustificacion";
import type {
  ResultadoCancelacionVacacionesMcp, SolicitudVacacionesId,
} from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import type { HorasAdicionalesNuevas } from "@/domain/liquidacion/HorasAdicionales";
import { validarHorasAdicionales } from "@/domain/liquidacion/HorasAdicionales";
import { validarHorasTrabajadas } from "@/domain/liquidacion/HorasTrabajadas";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";
import { idDe } from "@/domain/shared/Ids";
import { validarDiaCalendario, validarCorreccionDiaCalendario, validarRangoCalendario } from "@/domain/liquidacion/CalendarioFeriados";
import { DomainError } from "@/domain/shared/DomainError";
import { crearRegistroLecturaMcp, type RegistrarLecturaMcp } from "./registrarLecturaMcp";
import { crearRegistroEscrituraMcp } from "./registrarEscrituraMcp";

/**
 * Servidor MCP del recurso único (TK-85), armado por petición con el actor ya
 * autenticado para esa solicitud. No guarda estado entre peticiones: el
 * transporte stateless crea un servidor nuevo por cada POST y lo descarta.
 *
 * Fase de lectura: una sola herramienta real, `consultar_calendario_feriados`,
 * sobre el caso de uso existente (UC-75), que vuelve a exigir
 * `feriados:administrar` con los permisos efectivos de la conexión (RN-MCP-02).
 * Si el actor efectivo no tiene ese permiso, la herramienta queda deshabilitada
 * en esta petición: no aparece en `tools/list` y no se puede llamar, y el
 * caso de uso vuelve a verificar el permiso antes de leer.
 */
export interface DependenciasServidorMcp {
  readonly actor: ContextoUsuario;
  readonly auditar: (operacion: string, resultado: string) => Promise<boolean>;
  readonly registrarLecturasAdicionales?: (registrar: RegistrarLecturaMcp) => void;
  readonly consultarCalendarioFeriados: (
    actor: ContextoUsuario,
    desde: string,
    hasta: string,
  ) => Promise<readonly DiaCalendarioVista[]>;
  readonly conexionId?: string;
  readonly puedeEscribir?: boolean;
  readonly guardarDiaCalendarioMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DiaCalendarioNuevo,
  ) => Promise<ResultadoGuardadoDiaMcp>;
  readonly corregirDiaCalendarioMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: number, datos: CorreccionDiaCalendario,
  ) => Promise<ResultadoCorregidoDiaMcp>;
  readonly eliminarDiaCalendarioMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: number,
  ) => Promise<ResultadoEliminadoDiaMcp>;
  readonly guardarHorasMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId,
    anio: number, mes: number, horas: number, motivo: string,
  ) => Promise<ResultadoCargaHorasMcp>;
  readonly guardarHorasAdicionalesMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: HorasAdicionalesNuevas,
  ) => Promise<ResultadoCargaHorasAdicionalesMcp>;
  readonly registrarFaltaMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosRegistroFalta,
  ) => Promise<ResultadoRegistroFaltaMcp>;
  readonly revisarJustificacionMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, falta: IdDe<"Falta">,
    aprobar: boolean, motivo: string | null,
  ) => Promise<ResultadoRevisionFaltaMcp>;
  readonly cancelarSolicitudVacacionesMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId,
    comentario: string | null,
  ) => Promise<ResultadoCancelacionVacacionesMcp>;
}

export const NOMBRE_HERRAMIENTA_CALENDARIO_FERIADOS = "consultar_calendario_feriados";
export const NOMBRE_HERRAMIENTA_GUARDAR_DIA_CALENDARIO = "guardar_dia_calendario";

/**
 * Tope inclusivo del rango consultable por MCP: un año bisiesto completo
 * (366 días), el mismo horizonte anual que muestra la pantalla de feriados.
 * Es una cota del transporte contra consultas sin límite, no una regla de
 * negocio nueva: la validez del rango sigue siendo la de `validarRangoCalendario`.
 */
export const DIAS_MAXIMOS_RANGO_FERIADOS = 366;

const DIA_MS = 86_400_000;
const idEntrada = z.number().int().positive().safe();
const fechaEntrada = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const claveIdempotenciaEntrada = z.string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$/)
  .describe("Clave estable de 8 a 128 caracteres para reintentos seguros.");

export function crearServidorMcp(dependencias: DependenciasServidorMcp): McpServer {
  const servidor = new McpServer({ name: "rrhh-mcp", version: "0.1.0" });
  const { actor, consultarCalendarioFeriados } = dependencias;
  const registrar = crearRegistroLecturaMcp(servidor, actor, dependencias.auditar);

  registrar({
      nombre: NOMBRE_HERRAMIENTA_CALENDARIO_FERIADOS,
      titulo: "Consultar calendario de feriados",
      descripcion:
        "Lista los días especiales (feriados nacionales y días no laborables) del calendario " +
        "de la empresa de la conexión MCP entre dos fechas ISO inclusivas (desde y hasta, " +
        "YYYY-MM-DD), con un rango máximo de 366 días. Requiere el permiso feriados:administrar.",
      entrada: z.object({
        desde: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .describe("Primera fecha del rango inclusivo, en formato ISO YYYY-MM-DD."),
        hasta: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .describe("Última fecha del rango inclusivo, en formato ISO YYYY-MM-DD."),
      }),
      salida: z.object({
        dias: z.array(
          z.object({
            id: z.number(),
            fecha: z.string(),
            nombre: z.string(),
            tipo: z.enum(["FERIADO_NACIONAL", "DIA_NO_LABORABLE"]),
          }),
        ),
      }),
      autorizada: (usuario) => usuario.permisos.has("feriados:administrar"),
      ejecutar: async (usuario, { desde, hasta }) => {
        const rango = validarRangoCalendario(desde, hasta);
        const diasEntreExtremos =
          Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA_MS) + 1;
        if (!(diasEntreExtremos >= 1) || diasEntreExtremos > DIAS_MAXIMOS_RANGO_FERIADOS) {
          throw new DomainError("FER-CALENDARIO-RANGO-INVALIDO", { desde, hasta });
        }
        const dias = await consultarCalendarioFeriados(usuario, rango.desde, rango.hasta);
        return { dias };
      },
  });

  const registrarEscritura = crearRegistroEscrituraMcp(
    servidor,
    {
      actor,
      conexionId: dependencias.conexionId ?? "",
      puedeEscribir: dependencias.puedeEscribir === true,
    },
    dependencias.auditar,
  );

  if (dependencias.guardarDiaCalendarioMcp) {
    const guardarDia = dependencias.guardarDiaCalendarioMcp;
    registrarEscritura({
      nombre: NOMBRE_HERRAMIENTA_GUARDAR_DIA_CALENDARIO,
      titulo: "Guardar día en el calendario",
      descripcion:
        "Crea un feriado nacional o día no laborable en el calendario de la empresa de la " +
        "conexión MCP. Requiere autorización explícita de escritura, el permiso " +
        "feriados:administrar y una clave de idempotencia estable para reintentos seguros.",
      destructiva: false,
      entrada: z.object({
        fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
          .describe("Fecha ISO YYYY-MM-DD del día especial."),
        nombre: z.string().trim().min(1).max(500)
          .describe("Nombre visible del día especial."),
        tipo: z.enum(["FERIADO_NACIONAL", "DIA_NO_LABORABLE"])
          .describe("Tipo de día especial."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("feriados:administrar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => validarDiaCalendario(entrada),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await guardarDia(usuario, sello, validarDiaCalendario(entrada));
        const { repetida, ...dia } = resultado;
        return { resultado: dia, repetida };
      },
    });
  }

  if (dependencias.corregirDiaCalendarioMcp) {
    const corregirDia = dependencias.corregirDiaCalendarioMcp;
    registrarEscritura({
      nombre: "corregir_dia_calendario",
      titulo: "Corregir día del calendario",
      descripcion: "Corrige nombre y tipo de un día del calendario de la empresa de la conexión MCP. Requiere escritura explícita, feriados:administrar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        id: idEntrada.describe("ID del día del calendario."),
        nombre: z.string().trim().min(1).max(500).describe("Nuevo nombre visible."),
        tipo: z.enum(["FERIADO_NACIONAL", "DIA_NO_LABORABLE"]).describe("Nuevo tipo de día."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("feriados:administrar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ id: entrada.id, ...validarCorreccionDiaCalendario(entrada) }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await corregirDia(usuario, sello, entrada.id, validarCorreccionDiaCalendario(entrada));
        const { repetida, ...dia } = resultado;
        return { resultado: dia, repetida };
      },
    });
  }

  if (dependencias.eliminarDiaCalendarioMcp) {
    const eliminarDia = dependencias.eliminarDiaCalendarioMcp;
    registrarEscritura({
      nombre: "eliminar_dia_calendario",
      titulo: "Eliminar día del calendario",
      descripcion: "Elimina un día sin confirmaciones del calendario de la empresa de la conexión MCP. Requiere escritura explícita, feriados:administrar y clave de idempotencia.",
      destructiva: true,
      entrada: z.object({
        id: idEntrada.describe("ID del día del calendario."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("feriados:administrar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ id: entrada.id }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await eliminarDia(usuario, sello, entrada.id);
        const { repetida, ...dia } = resultado;
        return { resultado: dia, repetida };
      },
    });
  }

  if (dependencias.guardarHorasMcp) {
    const guardarHoras = dependencias.guardarHorasMcp;
    registrarEscritura({
      nombre: "cargar_horas_trabajadas",
      titulo: "Cargar horas trabajadas",
      descripcion: "Confirma o corrige las horas trabajadas de un empleado en un período, con motivo. Requiere escritura explícita, horas:cargar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        anio: z.number().int().min(1).safe().describe("Año del período."),
        mes: z.number().int().min(1).max(12).describe("Mes del período."),
        horas: z.number().describe("Horas trabajadas, con hasta dos decimales."),
        motivo: z.string().trim().min(1).max(500).describe("Motivo de la carga o corrección."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("horas:cargar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({
        empleadoId: entrada.empleadoId, anio: entrada.anio, mes: entrada.mes,
        horas: validarHorasTrabajadas(entrada.horas), motivo: entrada.motivo.trim(),
      }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await guardarHoras(
          usuario, sello, idDe<"Empleado">(entrada.empleadoId), entrada.anio, entrada.mes,
          entrada.horas, entrada.motivo,
        );
        const { repetida, ...carga } = resultado;
        return { resultado: carga, repetida };
      },
    });
  }

  if (dependencias.guardarHorasAdicionalesMcp) {
    const guardarAdicionales = dependencias.guardarHorasAdicionalesMcp;
    registrarEscritura({
      nombre: "cargar_horas_adicionales",
      titulo: "Cargar horas adicionales",
      descripcion: "Carga minutos o un tramo adicional para un empleado en una fecha, con motivo. Requiere escritura explícita, horas:cargar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        fecha: fechaEntrada.describe("Fecha ISO YYYY-MM-DD."),
        modo: z.enum(["MINUTOS", "TRAMO"]).describe("Modo de la carga."),
        minutos: z.number().int().min(1).max(1440).nullable().optional().describe("Minutos adicionales cuando el modo es MINUTOS."),
        tramo: z.object({
          desde: z.number().int().min(0).max(1439), hasta: z.number().int().min(1).max(1440),
        }).nullable().optional().describe("Tramo en minutos desde medianoche cuando el modo es TRAMO."),
        motivo: z.string().trim().min(1).max(500).describe("Motivo de la carga."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("horas:cargar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => validarHorasAdicionales({
        empleadoId: idDe<"Empleado">(entrada.empleadoId),
        fecha: entrada.fecha,
        modo: entrada.modo,
        minutos: entrada.minutos ?? null,
        tramo: entrada.tramo ?? null,
        motivo: entrada.motivo,
      }),
      ejecutar: async (usuario, entrada, sello) => {
        const datos = validarHorasAdicionales({
          empleadoId: idDe<"Empleado">(entrada.empleadoId),
          fecha: entrada.fecha,
          modo: entrada.modo,
          minutos: entrada.minutos ?? null,
          tramo: entrada.tramo ?? null,
          motivo: entrada.motivo,
        });
        const resultado = await guardarAdicionales(usuario, sello, datos);
        const { repetida, ...carga } = resultado;
        return { resultado: carga, repetida };
      },
    });
  }

  if (dependencias.registrarFaltaMcp) {
    const registrarFalta = dependencias.registrarFaltaMcp;
    registrarEscritura({
      nombre: "registrar_falta",
      titulo: "Registrar falta",
      descripcion: "Registra una falta para un empleado en un rango de fechas. Requiere escritura explícita, faltas:registrar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        tipoFaltaId: idEntrada.describe("ID del tipo de falta."),
        desde: fechaEntrada.describe("Primera fecha ISO YYYY-MM-DD."),
        hasta: fechaEntrada.describe("Última fecha ISO YYYY-MM-DD."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("faltas:registrar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({
        empleadoId: entrada.empleadoId, tipoFaltaId: entrada.tipoFaltaId,
        desde: entrada.desde, hasta: entrada.hasta,
      }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await registrarFalta(usuario, sello, {
          empleadoId: idDe<"Empleado">(entrada.empleadoId),
          tipoFaltaId: idDe<"TipoFalta">(entrada.tipoFaltaId),
          desde: entrada.desde,
          hasta: entrada.hasta,
        });
        const { repetida, ...falta } = resultado;
        return { resultado: falta, repetida };
      },
    });
  }

  if (dependencias.revisarJustificacionMcp) {
    const revisarJustificacion = dependencias.revisarJustificacionMcp;
    registrarEscritura({
      nombre: "revisar_justificacion",
      titulo: "Revisar justificación de falta",
      descripcion: "Aprueba o rechaza la justificación pendiente de una falta. Rechazar exige motivo. Requiere escritura explícita, faltas:revisar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        faltaId: idEntrada.describe("ID de la falta."),
        aprobar: z.boolean().describe("Verdadero para aprobar; falso para rechazar."),
        motivo: z.string().trim().max(500).nullable().optional().describe("Motivo obligatorio cuando se rechaza."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("faltas:revisar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({
        faltaId: entrada.faltaId, aprobar: entrada.aprobar,
        motivo: entrada.motivo?.trim() ? entrada.motivo.trim() : null,
      }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await revisarJustificacion(
          usuario, sello, idDe<"Falta">(entrada.faltaId), entrada.aprobar,
          entrada.motivo?.trim() ? entrada.motivo.trim() : null,
        );
        const { repetida, ...revision } = resultado;
        return { resultado: revision, repetida };
      },
    });
  }

  if (dependencias.cancelarSolicitudVacacionesMcp) {
    const cancelarSolicitud = dependencias.cancelarSolicitudVacacionesMcp;
    registrarEscritura({
      nombre: "cancelar_solicitud_vacaciones",
      titulo: "Cancelar solicitud de vacaciones",
      descripcion: "Cancela una solicitud de vacaciones según las reglas vigentes. Requiere escritura explícita, vacaciones:solicitar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        solicitudId: idEntrada.describe("ID de la solicitud de vacaciones."),
        comentario: z.string().trim().max(500).nullable().optional().describe("Comentario opcional de la cancelación."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("vacaciones:solicitar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({
        solicitudId: entrada.solicitudId,
        comentario: entrada.comentario?.trim() ? entrada.comentario.trim() : null,
      }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await cancelarSolicitud(
          usuario, sello, idDe<"SolicitudVacaciones">(entrada.solicitudId),
          entrada.comentario?.trim() ? entrada.comentario.trim() : null,
        );
        const { repetida, ...cancelacion } = resultado;
        return { resultado: cancelacion, repetida };
      },
    });
  }

  dependencias.registrarLecturasAdicionales?.(registrar);
  return servidor;
}
