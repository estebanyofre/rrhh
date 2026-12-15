import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type {
  ConfirmacionFeriadoNueva, CorreccionDiaCalendario, DiaCalendarioNuevo, DiaCalendarioVista,
  ResultadoConfirmacionFeriadoMcp, ResultadoCorregidoDiaMcp, ResultadoEliminadoDiaMcp,
  ResultadoGuardadoDiaMcp,
} from "@/application/liquidacion/CalendarioFeriados";
import { validarConfirmacionFeriado } from "@/domain/liquidacion/CalendarioFeriados";
import type { ResultadoJustificacionMcp } from "@/application/disciplina/JustificarFalta";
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
  ResultadoCancelacionVacacionesMcp, ResultadoResolucionVacacionesMcp, SolicitudVacacionesId,
} from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import type {
  ResultadoPreparacionConfirmacionMcp, ResultadoBajaEmpleadoMcp,
} from "@/application/personal/RegistrarBajaEmpleado";
import type {
  DatosRegistroSancionMcp, ResultadoAnulacionSancionMcp, ResultadoRegistroSancionMcp,
} from "@/application/disciplina/GestionarSancionesMcp";
import { normalizarDatosRegistroSancionMcp } from "@/application/disciplina/GestionarSancionesMcp";
import type {
  DatosSolicitudVacaciones, ResultadoSolicitudVacacionesMcp,
} from "@/application/vacaciones/SolicitarVacaciones";
import type {
  AltaEmpleado, ResultadoAltaEmpleadoMcp,
} from "@/application/personal/CrearEmpleado";
import type {
  DatosEditablesEmpleado, ResultadoEdicionEmpleadoMcp,
} from "@/application/personal/EditarEmpleado";
import type {
  CambioCategoriaEmpleado, ResultadoCambioCategoriaEmpleadoMcp,
} from "@/application/personal/CambiarCategoriaEmpleado";
import type {
  CambioUnidadEmpleado, ResultadoCambioUnidadEmpleadoMcp,
} from "@/application/personal/CambiarUnidadEmpleado";
import type {
  DatosHorarioNuevo, ResultadoHorarioMcp,
} from "@/application/personal/ConfigurarHorario";
import type {
  ResultadoExcepcionHorarioMcp, ResultadoQuitarExcepcionHorarioMcp,
} from "@/application/personal/GestionarExcepcionHorario";
import type { ExcepcionHorario } from "@/domain/personal/Horario";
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
 * Cada herramienta se anuncia solo cuando el actor efectivo tiene el
 * permiso de su caso de uso (RN-MCP-02); las de escritura además exigen la
 * concesión explícita de la conexión y se confirman en su transacción.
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
  readonly crearEmpleadoMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: Omit<AltaEmpleado, "empresaId">,
  ) => Promise<ResultadoAltaEmpleadoMcp>;
  readonly editarEmpleadoMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: EmpleadoId, cambios: DatosEditablesEmpleado,
  ) => Promise<ResultadoEdicionEmpleadoMcp>;
  readonly cambiarUnidadEmpleadoMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: CambioUnidadEmpleado,
  ) => Promise<ResultadoCambioUnidadEmpleadoMcp>;
  readonly cambiarCategoriaEmpleadoMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: CambioCategoriaEmpleado,
  ) => Promise<ResultadoCambioCategoriaEmpleadoMcp>;
  readonly guardarHorarioMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, datos: DatosHorarioNuevo,
  ) => Promise<ResultadoHorarioMcp>;
  readonly agregarExcepcionHorarioMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, excepcion: ExcepcionHorario,
  ) => Promise<ResultadoExcepcionHorarioMcp>;
  readonly quitarExcepcionHorarioMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, fecha: string,
  ) => Promise<ResultadoQuitarExcepcionHorarioMcp>;
  readonly solicitarVacacionesMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosSolicitudVacaciones,
  ) => Promise<ResultadoSolicitudVacacionesMcp>;
  readonly aprobarSolicitudVacacionesMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId,
  ) => Promise<ResultadoResolucionVacacionesMcp>;
  readonly rechazarSolicitudVacacionesMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, solicitud: SolicitudVacacionesId, motivo: string,
  ) => Promise<ResultadoResolucionVacacionesMcp>;
  readonly prepararBajaMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: EmpleadoId, fechaEgreso: string, motivo: string,
  ) => Promise<ResultadoPreparacionConfirmacionMcp>;
  readonly ejecutarBajaMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number,
    id: EmpleadoId, fechaEgreso: string, motivo: string,
  ) => Promise<ResultadoBajaEmpleadoMcp>;
  readonly prepararRegistroSancionMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosRegistroSancionMcp,
  ) => Promise<ResultadoPreparacionConfirmacionMcp>;
  readonly ejecutarRegistroSancionMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number, datos: DatosRegistroSancionMcp,
  ) => Promise<ResultadoRegistroSancionMcp>;
  readonly prepararAnulacionSancionMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, sancionId: IdDe<"Sancion">, motivo: string,
  ) => Promise<ResultadoPreparacionConfirmacionMcp>;
  readonly ejecutarAnulacionSancionMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number,
    sancionId: IdDe<"Sancion">, motivo: string,
  ) => Promise<ResultadoAnulacionSancionMcp>;
  readonly prepararConfirmacionFeriadoMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: ConfirmacionFeriadoNueva,
  ) => Promise<ResultadoPreparacionConfirmacionMcp>;
  readonly ejecutarConfirmacionFeriadoMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number, datos: ConfirmacionFeriadoNueva,
  ) => Promise<ResultadoConfirmacionFeriadoMcp>;
  readonly justificarFaltaMcp?: (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, faltaId: IdDe<"Falta">, texto: string,
  ) => Promise<ResultadoJustificacionMcp>;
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
            pagaSiNoTrabaja: z.boolean().optional(),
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
        pagaSiNoTrabaja: z.boolean().optional()
          .describe("Solo en un día no laborable: paga las horas programadas si no se trabaja (TK-103)."),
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
        pagaSiNoTrabaja: z.boolean().optional()
          .describe("Solo en un día no laborable: paga las horas programadas si no se trabaja (TK-103)."),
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

  if (dependencias.crearEmpleadoMcp) {
    const crearEmpleado = dependencias.crearEmpleadoMcp;
    registrarEscritura({
      nombre: "crear_empleado",
      titulo: "Crear empleado",
      descripcion: "Da de alta un empleado con unidad, categoría y forma de pago de la empresa de la conexión MCP, sin aceptar empresa por herramienta. Requiere escritura explícita, personal:escribir y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        unidadId: idEntrada.describe("ID de la unidad de negocio."),
        categoriaId: idEntrada.describe("ID de la categoría."),
        formaPagoId: idEntrada.describe("ID de la forma de pago."),
        dni: z.string().describe("DNI de 8 dígitos."),
        nombres: z.string().trim().min(1).max(200).describe("Nombres del empleado."),
        apellido: z.string().trim().min(1).max(200).describe("Apellido del empleado."),
        fechaIngreso: fechaEntrada.describe("Fecha de ingreso ISO YYYY-MM-DD."),
        cuitCuil: z.string().optional().describe("CUIT/CUIL de 11 dígitos."),
        fechaNacimiento: fechaEntrada.optional().describe("Fecha de nacimiento ISO YYYY-MM-DD."),
        calle: z.string().max(500).optional(), numero: z.string().max(100).optional(),
        pisoDepartamento: z.string().max(100).optional(), localidad: z.string().max(200).optional(),
        provincia: z.string().max(200).optional(), codigoPostal: z.string().max(20).optional(),
        telefono: z.string().max(100).optional(), email: z.string().max(320).optional(),
        banco: z.string().max(200).optional(), cbu: z.string().optional().describe("CBU de 22 dígitos."),
        aliasBancario: z.string().max(100).optional(), observaciones: z.string().max(2000).optional(),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("personal:escribir"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => {
        const { claveIdempotencia: _clave, ...datos } = entrada;
        return datos;
      },
      ejecutar: async (usuario, entrada, sello) => {
        const { claveIdempotencia: _clave, ...datos } = entrada;
        const resultado = await crearEmpleado(usuario, sello, {
          ...datos,
          unidadId: idDe<"UnidadNegocio">(datos.unidadId),
          categoriaId: idDe<"Categoria">(datos.categoriaId),
          formaPagoId: idDe<"FormaPago">(datos.formaPagoId),
        });
        const { repetida, ...empleado } = resultado;
        return { resultado: empleado, repetida };
      },
    });
  }

  if (dependencias.editarEmpleadoMcp) {
    const editarEmpleado = dependencias.editarEmpleadoMcp;
    registrarEscritura({
      nombre: "editar_empleado",
      titulo: "Editar datos del empleado",
      descripcion: "Edita nombres, apellido, DNI y datos opcionales de un empleado de la empresa de la conexión MCP. Requiere escritura explícita, personal:escribir y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        nombres: z.string().trim().min(1).max(200), apellido: z.string().trim().min(1).max(200),
        dni: z.string(),
        cuitCuil: z.string().nullable().optional(), fechaNacimiento: fechaEntrada.nullable().optional(),
        calle: z.string().max(500).nullable().optional(), numero: z.string().max(100).nullable().optional(),
        pisoDepartamento: z.string().max(100).nullable().optional(),
        localidad: z.string().max(200).nullable().optional(), provincia: z.string().max(200).nullable().optional(),
        codigoPostal: z.string().max(20).nullable().optional(), telefono: z.string().max(100).nullable().optional(),
        email: z.string().max(320).nullable().optional(), banco: z.string().max(200).nullable().optional(),
        cbu: z.string().nullable().optional(), aliasBancario: z.string().max(100).nullable().optional(),
        observaciones: z.string().max(2000).nullable().optional(),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("personal:escribir"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => {
        const { empleadoId, claveIdempotencia: _clave, ...cambios } = entrada;
        return { empleadoId, cambios };
      },
      ejecutar: async (usuario, entrada, sello) => {
        const { empleadoId, claveIdempotencia: _clave, ...cambios } = entrada;
        const resultado = await editarEmpleado(usuario, sello, idDe<"Empleado">(empleadoId), cambios);
        const { repetida, ...empleado } = resultado;
        return { resultado: empleado, repetida };
      },
    });
  }

  if (dependencias.cambiarUnidadEmpleadoMcp) {
    const cambiarUnidad = dependencias.cambiarUnidadEmpleadoMcp;
    registrarEscritura({
      nombre: "cambiar_unidad_empleado",
      titulo: "Cambiar unidad del empleado",
      descripcion: "Cambia la unidad vigente de un empleado desde una fecha. Requiere escritura explícita, personal:escribir y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        unidadId: idEntrada.describe("ID de la nueva unidad."),
        vigenteDesde: fechaEntrada.describe("Fecha de inicio ISO YYYY-MM-DD."),
        motivo: z.string().trim().max(500).nullable().optional().describe("Motivo opcional."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("personal:escribir"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({
        empleadoId: entrada.empleadoId, unidadId: entrada.unidadId,
        vigenteDesde: entrada.vigenteDesde, motivo: entrada.motivo?.trim() || undefined,
      }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await cambiarUnidad(usuario, sello, {
          empleadoId: idDe<"Empleado">(entrada.empleadoId),
          unidadId: idDe<"UnidadNegocio">(entrada.unidadId),
          vigenteDesde: entrada.vigenteDesde,
          motivo: entrada.motivo?.trim() || undefined,
        });
        const { repetida, ...asignacion } = resultado;
        return { resultado: asignacion, repetida };
      },
    });
  }

  if (dependencias.cambiarCategoriaEmpleadoMcp) {
    const cambiarCategoria = dependencias.cambiarCategoriaEmpleadoMcp;
    registrarEscritura({
      nombre: "cambiar_categoria_empleado",
      titulo: "Cambiar categoría del empleado",
      descripcion: "Cambia la categoría vigente de un empleado desde una fecha, sin cambiar precios. Requiere escritura explícita, categorias:administrar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        categoriaId: idEntrada.describe("ID de la nueva categoría."),
        vigenteDesde: fechaEntrada.describe("Fecha de inicio ISO YYYY-MM-DD."),
        motivo: z.string().trim().max(500).nullable().optional().describe("Motivo opcional."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("categorias:administrar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({
        empleadoId: entrada.empleadoId, categoriaId: entrada.categoriaId,
        vigenteDesde: entrada.vigenteDesde, motivo: entrada.motivo?.trim() || undefined,
      }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await cambiarCategoria(usuario, sello, {
          empleadoId: idDe<"Empleado">(entrada.empleadoId),
          categoriaId: idDe<"Categoria">(entrada.categoriaId),
          vigenteDesde: entrada.vigenteDesde,
          motivo: entrada.motivo?.trim() || undefined,
        });
        const { repetida, ...asignacion } = resultado;
        return { resultado: asignacion, repetida };
      },
    });
  }

  const tramoEntrada = z.object({
    desde: z.number().int().min(0).max(1439), hasta: z.number().int().min(1).max(1440),
  });
  if (dependencias.guardarHorarioMcp) {
    const guardarHorario = dependencias.guardarHorarioMcp;
    registrarEscritura({
      nombre: "configurar_horario",
      titulo: "Configurar horario del empleado",
      descripcion: "Crea una nueva vigencia de horario para un empleado. Requiere escritura explícita, personal:escribir y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        vigenteDesde: fechaEntrada.describe("Fecha de inicio ISO YYYY-MM-DD."),
        semanasCiclo: z.number().int().min(1).max(26).describe("Cantidad de semanas del ciclo."),
        reglasSemanales: z.array(z.object({
          diaSemana: z.number().int().min(1).max(7), semanaCiclo: z.number().int().min(1).max(26),
          tramos: z.array(tramoEntrada),
        })).describe("Reglas semanales por día y semana del ciclo."),
        reglasMensuales: z.array(z.object({
          diaSemana: z.number().int().min(1).max(7), ocurrencia: z.number().int().min(1).max(5),
          tramos: z.array(tramoEntrada),
        })).describe("Reglas mensuales por ocurrencia."),
        excepciones: z.array(z.object({
          fecha: fechaEntrada, sinJornada: z.boolean(), tramos: z.array(tramoEntrada),
        })).describe("Excepciones puntuales incluidas en la vigencia."),
        motivo: z.string().trim().max(500).nullable().optional().describe("Motivo opcional."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("personal:escribir"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => {
        const { empleadoId, claveIdempotencia: _clave, ...datos } = entrada;
        return { empleadoId, datos: { ...datos, motivo: datos.motivo?.trim() || undefined } };
      },
      ejecutar: async (usuario, entrada, sello) => {
        const { empleadoId, claveIdempotencia: _clave, ...datos } = entrada;
        const resultado = await guardarHorario(usuario, sello, idDe<"Empleado">(empleadoId), {
          ...datos, motivo: datos.motivo?.trim() || undefined,
        });
        const { repetida, ...horario } = resultado;
        return { resultado: horario, repetida };
      },
    });
  }

  if (dependencias.agregarExcepcionHorarioMcp) {
    const agregarExcepcion = dependencias.agregarExcepcionHorarioMcp;
    registrarEscritura({
      nombre: "agregar_excepcion_horario",
      titulo: "Agregar excepción de horario",
      descripcion: "Agrega o reemplaza una excepción puntual en la vigencia abierta del horario. Requiere escritura explícita, personal:escribir y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        excepcion: z.object({
          fecha: fechaEntrada.describe("Fecha ISO YYYY-MM-DD."),
          sinJornada: z.boolean().describe("Verdadero si ese día no hay jornada."),
          tramos: z.array(tramoEntrada).describe("Tramos trabajados cuando sinJornada es falso."),
        }).describe("Excepción puntual."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("personal:escribir"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ empleadoId: entrada.empleadoId, excepcion: entrada.excepcion }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await agregarExcepcion(
          usuario, sello, idDe<"Empleado">(entrada.empleadoId), entrada.excepcion,
        );
        const { repetida, ...excepcion } = resultado;
        return { resultado: excepcion, repetida };
      },
    });
  }

  if (dependencias.quitarExcepcionHorarioMcp) {
    const quitarExcepcion = dependencias.quitarExcepcionHorarioMcp;
    registrarEscritura({
      nombre: "quitar_excepcion_horario",
      titulo: "Quitar excepción de horario",
      descripcion: "Quita una excepción puntual de la vigencia abierta del horario. Requiere escritura explícita, personal:escribir y clave de idempotencia.",
      destructiva: true,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        fecha: fechaEntrada.describe("Fecha ISO YYYY-MM-DD de la excepción."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("personal:escribir"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ empleadoId: entrada.empleadoId, fecha: entrada.fecha }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await quitarExcepcion(
          usuario, sello, idDe<"Empleado">(entrada.empleadoId), entrada.fecha,
        );
        const { repetida, ...excepcion } = resultado;
        return { resultado: excepcion, repetida };
      },
    });
  }

  if (dependencias.solicitarVacacionesMcp) {
    const solicitarVacaciones = dependencias.solicitarVacacionesMcp;
    registrarEscritura({
      nombre: "solicitar_vacaciones",
      titulo: "Solicitar vacaciones",
      descripcion: "Crea una solicitud de vacaciones y devuelve la advertencia de cobertura no bloqueante calculada en la misma transacción. Requiere escritura explícita, vacaciones:solicitar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        anioPeriodo: z.number().int().min(1).safe().describe("Año del período de vacaciones."),
        desde: fechaEntrada.describe("Primera fecha ISO YYYY-MM-DD."),
        hasta: fechaEntrada.describe("Última fecha ISO YYYY-MM-DD."),
        comentario: z.string().trim().max(500).nullable().optional().describe("Comentario opcional."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("vacaciones:solicitar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({
        empleadoId: entrada.empleadoId, anioPeriodo: entrada.anioPeriodo,
        desde: entrada.desde, hasta: entrada.hasta,
        comentario: entrada.comentario?.trim() ? entrada.comentario.trim() : null,
      }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await solicitarVacaciones(usuario, sello, {
          empleadoId: idDe<"Empleado">(entrada.empleadoId),
          anioPeriodo: entrada.anioPeriodo,
          desde: entrada.desde,
          hasta: entrada.hasta,
          comentario: entrada.comentario?.trim() ? entrada.comentario.trim() : null,
        });
        const { repetida, ...solicitud } = resultado;
        return { resultado: solicitud, repetida };
      },
    });
  }

  if (dependencias.aprobarSolicitudVacacionesMcp) {
    const aprobarSolicitud = dependencias.aprobarSolicitudVacacionesMcp;
    registrarEscritura({
      nombre: "aprobar_solicitud_vacaciones",
      titulo: "Aprobar solicitud de vacaciones",
      descripcion: "Aprueba una solicitud pendiente y devuelve la advertencia de cobertura calculada en la misma transacción. Requiere escritura explícita, vacaciones:aprobar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        solicitudId: idEntrada.describe("ID de la solicitud."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("vacaciones:aprobar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ solicitudId: entrada.solicitudId }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await aprobarSolicitud(
          usuario, sello, idDe<"SolicitudVacaciones">(entrada.solicitudId),
        );
        const { repetida, ...resolucion } = resultado;
        return { resultado: resolucion, repetida };
      },
    });
  }

  if (dependencias.rechazarSolicitudVacacionesMcp) {
    const rechazarSolicitud = dependencias.rechazarSolicitudVacacionesMcp;
    registrarEscritura({
      nombre: "rechazar_solicitud_vacaciones",
      titulo: "Rechazar solicitud de vacaciones",
      descripcion: "Rechaza una solicitud pendiente con motivo obligatorio. Requiere escritura explícita, vacaciones:aprobar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        solicitudId: idEntrada.describe("ID de la solicitud."),
        motivo: z.string().trim().min(1).max(500).describe("Motivo del rechazo."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("vacaciones:aprobar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ solicitudId: entrada.solicitudId, motivo: entrada.motivo.trim() }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await rechazarSolicitud(
          usuario, sello, idDe<"SolicitudVacaciones">(entrada.solicitudId), entrada.motivo,
        );
        const { repetida, ...resolucion } = resultado;
        return { resultado: resolucion, repetida };
      },
    });
  }

  const confirmacionEntrada = idEntrada.describe("ID de la confirmación aprobada en la web.");
  if (dependencias.prepararBajaMcp) {
    const preparar = dependencias.prepararBajaMcp;
    registrarEscritura({
      nombre: "preparar_registrar_baja",
      titulo: "Preparar baja de empleado",
      descripcion: "Crea una solicitud de baja pendiente de aprobación web de RRHH/ADMIN. No registra la baja. Requiere escritura explícita, personal:escribir y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        empleadoId: idEntrada.describe("ID del empleado."),
        fechaEgreso: fechaEntrada.describe("Fecha de egreso ISO YYYY-MM-DD."),
        motivo: z.string().trim().min(1).max(500).describe("Motivo de la baja."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("personal:escribir"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ empleadoId: entrada.empleadoId, fechaEgreso: entrada.fechaEgreso, motivo: entrada.motivo.trim() }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await preparar(usuario, sello, idDe<"Empleado">(entrada.empleadoId), entrada.fechaEgreso, entrada.motivo);
        const { repetida, ...preparacion } = resultado;
        return { resultado: preparacion, repetida };
      },
    });
  }

  if (dependencias.ejecutarBajaMcp) {
    const ejecutar = dependencias.ejecutarBajaMcp;
    registrarEscritura({
      nombre: "ejecutar_registrar_baja",
      titulo: "Ejecutar baja confirmada",
      descripcion: "Ejecuta una baja aprobada en la web, con los mismos datos y objetivo confirmados. Requiere escritura explícita, personal:escribir y clave de idempotencia.",
      destructiva: true,
      entrada: z.object({
        confirmacionId: confirmacionEntrada,
        empleadoId: idEntrada.describe("ID del empleado."),
        fechaEgreso: fechaEntrada.describe("Fecha de egreso ISO YYYY-MM-DD."),
        motivo: z.string().trim().min(1).max(500).describe("Motivo de la baja."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("personal:escribir"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ empleadoId: entrada.empleadoId, fechaEgreso: entrada.fechaEgreso, motivo: entrada.motivo.trim() }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await ejecutar(usuario, sello, entrada.confirmacionId, idDe<"Empleado">(entrada.empleadoId), entrada.fechaEgreso, entrada.motivo);
        const { repetida, ...baja } = resultado;
        return { resultado: baja, repetida };
      },
    });
  }

  const sancionEntrada = {
    empleadoId: idEntrada.describe("ID del empleado."),
    nivelId: idEntrada.describe("ID del nivel de sanción."),
    fechaHecho: fechaEntrada.describe("Fecha del hecho ISO YYYY-MM-DD."),
    fechaAplicacion: fechaEntrada.describe("Fecha de aplicación ISO YYYY-MM-DD."),
    titulo: z.string().trim().min(1).max(200).describe("Título breve de la sanción."),
    descripcion: z.string().trim().max(2000).nullable().optional().describe("Descripción opcional."),
  };
  const datosSancionDesdeEntrada = (entrada: {
    empleadoId: number; nivelId: number; fechaHecho: string; fechaAplicacion: string;
    titulo: string; descripcion?: string | null;
  }): DatosRegistroSancionMcp => normalizarDatosRegistroSancionMcp({
    empleadoId: idDe<"Empleado">(entrada.empleadoId),
    nivelId: idDe<"NivelSancion">(entrada.nivelId),
    fechaHecho: entrada.fechaHecho,
    fechaAplicacion: entrada.fechaAplicacion,
    titulo: entrada.titulo,
    descripcion: entrada.descripcion ?? null,
  });
  const payloadSancion = (entrada: {
    empleadoId: number; nivelId: number; fechaHecho: string; fechaAplicacion: string;
    titulo: string; descripcion?: string | null;
  }) => {
    const datos = datosSancionDesdeEntrada(entrada);
    return {
      empleadoId: Number(datos.empleadoId), nivelId: Number(datos.nivelId),
      fechaHecho: datos.fechaHecho, fechaAplicacion: datos.fechaAplicacion,
      titulo: datos.titulo, descripcion: datos.descripcion,
    };
  };

  if (dependencias.prepararRegistroSancionMcp) {
    const preparar = dependencias.prepararRegistroSancionMcp;
    registrarEscritura({
      nombre: "preparar_registrar_sancion",
      titulo: "Preparar registro de sanción",
      descripcion: "Crea una solicitud de sanción pendiente de aprobación web de RRHH/ADMIN. No registra la sanción. Requiere escritura explícita, sanciones:registrar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({ ...sancionEntrada, claveIdempotencia: claveIdempotenciaEntrada }),
      autorizada: (usuario) => usuario.permisos.has("sanciones:registrar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: payloadSancion,
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await preparar(usuario, sello, datosSancionDesdeEntrada(entrada));
        const { repetida, ...preparacion } = resultado;
        return { resultado: preparacion, repetida };
      },
    });
  }

  if (dependencias.ejecutarRegistroSancionMcp) {
    const ejecutar = dependencias.ejecutarRegistroSancionMcp;
    registrarEscritura({
      nombre: "ejecutar_registrar_sancion",
      titulo: "Ejecutar registro de sanción confirmado",
      descripcion: "Registra una sanción aprobada en la web, con los mismos datos y objetivo confirmados. Requiere escritura explícita, sanciones:registrar y clave de idempotencia.",
      destructiva: true,
      entrada: z.object({ confirmacionId: confirmacionEntrada, ...sancionEntrada, claveIdempotencia: claveIdempotenciaEntrada }),
      autorizada: (usuario) => usuario.permisos.has("sanciones:registrar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: payloadSancion,
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await ejecutar(usuario, sello, entrada.confirmacionId, datosSancionDesdeEntrada(entrada));
        const { repetida, ...sancion } = resultado;
        return { resultado: sancion, repetida };
      },
    });
  }

  if (dependencias.prepararAnulacionSancionMcp) {
    const preparar = dependencias.prepararAnulacionSancionMcp;
    registrarEscritura({
      nombre: "preparar_anular_sancion",
      titulo: "Preparar anulación de sanción",
      descripcion: "Crea una solicitud de anulación pendiente de aprobación web. No anula la sanción. Requiere escritura explícita, sanciones:anular con perfil RRHH y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        sancionId: idEntrada.describe("ID de la sanción."),
        motivo: z.string().trim().min(1).max(500).describe("Motivo de la anulación."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.perfil === "RRHH" && usuario.permisos.has("sanciones:anular"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ sancionId: entrada.sancionId, motivo: entrada.motivo.trim() }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await preparar(usuario, sello, idDe<"Sancion">(entrada.sancionId), entrada.motivo);
        const { repetida, ...preparacion } = resultado;
        return { resultado: preparacion, repetida };
      },
    });
  }

  if (dependencias.ejecutarAnulacionSancionMcp) {
    const ejecutar = dependencias.ejecutarAnulacionSancionMcp;
    registrarEscritura({
      nombre: "ejecutar_anular_sancion",
      titulo: "Ejecutar anulación confirmada",
      descripcion: "Anula una sanción aprobada en la web, con el mismo motivo y objetivo confirmados. Requiere escritura explícita, sanciones:anular con perfil RRHH y clave de idempotencia.",
      destructiva: true,
      entrada: z.object({
        confirmacionId: confirmacionEntrada,
        sancionId: idEntrada.describe("ID de la sanción."),
        motivo: z.string().trim().min(1).max(500).describe("Motivo de la anulación."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.perfil === "RRHH" && usuario.permisos.has("sanciones:anular"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ sancionId: entrada.sancionId, motivo: entrada.motivo.trim() }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await ejecutar(usuario, sello, entrada.confirmacionId, idDe<"Sancion">(entrada.sancionId), entrada.motivo);
        const { repetida, ...anulacion } = resultado;
        return { resultado: anulacion, repetida };
      },
    });
  }

  const confirmacionFeriadoEntrada = {
    empleadoId: idEntrada.describe("ID del empleado."),
    calendarioId: idEntrada.describe("ID del día feriado del calendario."),
    tramos: z.array(tramoEntrada).describe("Tramos efectivamente trabajados; vacío confirma que no trabajó."),
    motivo: z.string().trim().min(1).max(500).describe("Motivo de la confirmación."),
  };
  const datosConfirmacionFeriado = (entrada: {
    empleadoId: number; calendarioId: number;
    tramos: readonly { readonly desde: number; readonly hasta: number }[]; motivo: string;
  }): ConfirmacionFeriadoNueva => validarConfirmacionFeriado({
    empleadoId: idDe<"Empleado">(entrada.empleadoId),
    calendarioId: entrada.calendarioId,
    tramos: entrada.tramos,
    motivo: entrada.motivo,
  });

  if (dependencias.prepararConfirmacionFeriadoMcp) {
    const preparar = dependencias.prepararConfirmacionFeriadoMcp;
    registrarEscritura({
      nombre: "preparar_confirmar_feriado",
      titulo: "Preparar confirmación de feriado",
      descripcion: "Crea una solicitud de confirmación de tramos trabajados pendiente de aprobación web. No acredita trabajo por sí sola. Requiere escritura explícita, feriados:administrar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({ ...confirmacionFeriadoEntrada, claveIdempotencia: claveIdempotenciaEntrada }),
      autorizada: (usuario) => usuario.permisos.has("feriados:administrar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => datosConfirmacionFeriado(entrada),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await preparar(usuario, sello, datosConfirmacionFeriado(entrada));
        const { repetida, ...preparacion } = resultado;
        return { resultado: preparacion, repetida };
      },
    });
  }

  if (dependencias.ejecutarConfirmacionFeriadoMcp) {
    const ejecutar = dependencias.ejecutarConfirmacionFeriadoMcp;
    registrarEscritura({
      nombre: "ejecutar_confirmar_feriado",
      titulo: "Ejecutar confirmación de feriado confirmada",
      descripcion: "Guarda los tramos efectivamente trabajados de una confirmación aprobada en la web. Requiere escritura explícita, feriados:administrar y clave de idempotencia.",
      destructiva: true,
      entrada: z.object({
        confirmacionId: confirmacionEntrada, ...confirmacionFeriadoEntrada,
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("feriados:administrar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => datosConfirmacionFeriado(entrada),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await ejecutar(
          usuario, sello, entrada.confirmacionId, datosConfirmacionFeriado(entrada),
        );
        const { repetida, ...confirmacion } = resultado;
        return { resultado: confirmacion, repetida };
      },
    });
  }

  if (dependencias.justificarFaltaMcp) {
    const justificar = dependencias.justificarFaltaMcp;
    registrarEscritura({
      nombre: "justificar_falta",
      titulo: "Justificar falta sin certificado",
      descripcion: "Presenta una justificación textual solo cuando el tipo de falta guardado no exige certificado. Si lo exige, devuelve MCP-CERTIFICADO-REQUERIDO y la carga debe hacerse por la web. Requiere escritura explícita, faltas:justificar y clave de idempotencia.",
      destructiva: false,
      entrada: z.object({
        faltaId: idEntrada.describe("ID de la falta."),
        texto: z.string().trim().min(1).max(2000).describe("Texto de la justificación."),
        claveIdempotencia: claveIdempotenciaEntrada,
      }),
      autorizada: (usuario) => usuario.permisos.has("faltas:justificar"),
      claveIdempotencia: (entrada) => entrada.claveIdempotencia,
      payloadCanonico: (entrada) => ({ faltaId: entrada.faltaId, texto: entrada.texto.trim() }),
      ejecutar: async (usuario, entrada, sello) => {
        const resultado = await justificar(usuario, sello, idDe<"Falta">(entrada.faltaId), entrada.texto);
        const { repetida, ...justificacion } = resultado;
        return { resultado: justificacion, repetida };
      },
    });
  }

  dependencias.registrarLecturasAdicionales?.(registrar);
  return servidor;
}
