import { randomUUID } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/sdk/types.js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { DiaCalendarioVista } from "@/application/liquidacion/CalendarioFeriados";
import {
  documentoMetadataProtegido,
  encabezadoDesafioBearer,
  type ConfiguracionMcp,
} from "./configuracionMcp";
import { crearServidorMcp, type DependenciasServidorMcp } from "./servidorMcp";
import type { RegistrarLecturaMcp } from "./registrarLecturaMcp";

/**
 * Transporte MCP `/mcp` Streamable HTTP stateless (TK-85).
 *
 * Cada petición se maneja completa y aislada: valida configuración, Origin,
 * credencial Bearer y versión de protocolo, arma un servidor nuevo con el
 * actor de esa petición y responde JSON (sin SSE persistente, sin sesión
 * guardada: `sessionIdGenerator: undefined` y `enableJsonResponse: true`).
 * El canal es sin cookies: la única credencial es el encabezado
 * `Authorization` de esa misma petición, y el token nunca se registra ni se
 * devuelve; ante cualquier fallo de autenticación la respuesta es el mismo
 * 401 con challenge `resource_metadata`, sin distinguir motivos ni filtrar
 * errores de la fuente de credenciales.
 */
export interface ActorMcpAutenticado {
  readonly actor: ContextoUsuario;
  readonly conexionId: string;
  readonly puedeEscribir: boolean;
}

export interface DependenciasManejadorMcp {
  /** Configuración vigente en esta petición; `null` deja el endpoint sin exponer. */
  readonly obtenerConfiguracion: () => ConfiguracionMcp | null;
  /** Autentica la petición actual (todo el alcance ya resuelto por la conexión). */
  readonly autenticar: (authorization: string | null) => Promise<ActorMcpAutenticado | null>;
  readonly admitir: (autenticado: ActorMcpAutenticado) => Promise<boolean>;
  readonly auditar: (
    autenticado: ActorMcpAutenticado, operacion: string, resultado: string, correlacion: string,
  ) => Promise<boolean>;
  readonly registrarLecturasAdicionales?: (registrar: RegistrarLecturaMcp) => void;
  readonly guardarDiaCalendarioMcp?: DependenciasServidorMcp["guardarDiaCalendarioMcp"];
  readonly corregirDiaCalendarioMcp?: DependenciasServidorMcp["corregirDiaCalendarioMcp"];
  readonly eliminarDiaCalendarioMcp?: DependenciasServidorMcp["eliminarDiaCalendarioMcp"];
  readonly guardarHorasMcp?: DependenciasServidorMcp["guardarHorasMcp"];
  readonly guardarHorasAdicionalesMcp?: DependenciasServidorMcp["guardarHorasAdicionalesMcp"];
  readonly registrarFaltaMcp?: DependenciasServidorMcp["registrarFaltaMcp"];
  readonly revisarJustificacionMcp?: DependenciasServidorMcp["revisarJustificacionMcp"];
  readonly cancelarSolicitudVacacionesMcp?: DependenciasServidorMcp["cancelarSolicitudVacacionesMcp"];
  readonly crearEmpleadoMcp?: DependenciasServidorMcp["crearEmpleadoMcp"];
  readonly editarEmpleadoMcp?: DependenciasServidorMcp["editarEmpleadoMcp"];
  readonly cambiarUnidadEmpleadoMcp?: DependenciasServidorMcp["cambiarUnidadEmpleadoMcp"];
  readonly cambiarCategoriaEmpleadoMcp?: DependenciasServidorMcp["cambiarCategoriaEmpleadoMcp"];
  readonly guardarHorarioMcp?: DependenciasServidorMcp["guardarHorarioMcp"];
  readonly agregarExcepcionHorarioMcp?: DependenciasServidorMcp["agregarExcepcionHorarioMcp"];
  readonly quitarExcepcionHorarioMcp?: DependenciasServidorMcp["quitarExcepcionHorarioMcp"];
  readonly solicitarVacacionesMcp?: DependenciasServidorMcp["solicitarVacacionesMcp"];
  readonly aprobarSolicitudVacacionesMcp?: DependenciasServidorMcp["aprobarSolicitudVacacionesMcp"];
  readonly rechazarSolicitudVacacionesMcp?: DependenciasServidorMcp["rechazarSolicitudVacacionesMcp"];
  readonly prepararBajaMcp?: DependenciasServidorMcp["prepararBajaMcp"];
  readonly ejecutarBajaMcp?: DependenciasServidorMcp["ejecutarBajaMcp"];
  readonly prepararRegistroSancionMcp?: DependenciasServidorMcp["prepararRegistroSancionMcp"];
  readonly ejecutarRegistroSancionMcp?: DependenciasServidorMcp["ejecutarRegistroSancionMcp"];
  readonly prepararAnulacionSancionMcp?: DependenciasServidorMcp["prepararAnulacionSancionMcp"];
  readonly ejecutarAnulacionSancionMcp?: DependenciasServidorMcp["ejecutarAnulacionSancionMcp"];
  readonly prepararConfirmacionFeriadoMcp?: DependenciasServidorMcp["prepararConfirmacionFeriadoMcp"];
  readonly ejecutarConfirmacionFeriadoMcp?: DependenciasServidorMcp["ejecutarConfirmacionFeriadoMcp"];
  readonly justificarFaltaMcp?: DependenciasServidorMcp["justificarFaltaMcp"];
  readonly consultarCalendarioFeriados: (
    actor: ContextoUsuario,
    desde: string,
    hasta: string,
  ) => Promise<readonly DiaCalendarioVista[]>;
}

const SIN_CACHE = { "Cache-Control": "private, no-store" } as const;
/** Las peticiones del catálogo de lectura son mínimas; se cota el cuerpo antes de parsear. */
const MAX_BYTES_PETICION = 64 * 1024;

function respuestaErrorJsonRpc(
  estado: number,
  codigo: number,
  mensaje: string,
  cabeceras: Record<string, string> = {},
): Response {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: codigo, message: mensaje } },
    { status: estado, headers: { ...SIN_CACHE, ...cabeceras } },
  );
}

function origenValido(peticion: Request, configuracion: ConfiguracionMcp): boolean {
  const origin = peticion.headers.get("origin");
  if (origin === null) return true; // Cliente no navegador: sin Origin no hay rebinding que temer.
  try {
    return new URL(origin).origin === new URL(configuracion.urlPublica).origin;
  } catch {
    return false;
  }
}

export function crearManejadorMcp(dependencias: DependenciasManejadorMcp) {
  return async function manejarPeticionMcp(peticion: Request): Promise<Response> {
    const configuracion = dependencias.obtenerConfiguracion();
    if (!configuracion) {
      return new Response(null, { status: 404, headers: SIN_CACHE });
    }

    if (!origenValido(peticion, configuracion)) {
      return respuestaErrorJsonRpc(403, -32000, "Origin no permitido.");
    }

    let autenticado: ActorMcpAutenticado | null;
    try {
      autenticado = await dependencias.autenticar(peticion.headers.get("authorization"));
    } catch {
      // Falla cerrada y respuesta indistinguible: el detalle de la fuente no
      // se devuelve ni se registra (podría nombrar credenciales internas).
      autenticado = null;
    }
    if (!autenticado) {
      return respuestaErrorJsonRpc(401, -32001, "No autenticado.", {
        "WWW-Authenticate": encabezadoDesafioBearer(configuracion),
      });
    }

    if (peticion.method !== "POST") {
      // Fase de lectura sin stream GET persistente: solo POST por petición.
      return respuestaErrorJsonRpc(405, -32000, "Método no permitido.", { Allow: "POST" });
    }

    const versionDeclarada = peticion.headers.get("mcp-protocol-version");
    if (versionDeclarada !== null && !SUPPORTED_PROTOCOL_VERSIONS.includes(versionDeclarada)) {
      return respuestaErrorJsonRpc(400, -32000, "Versión de protocolo no soportada.");
    }
    try {
      if (!await dependencias.admitir(autenticado)) {
        return respuestaErrorJsonRpc(429, -32000, "Solicitud no admitida.", { "Retry-After": "60" });
      }
    } catch {
      return respuestaErrorJsonRpc(503, -32603, "Servicio no disponible.");
    }

    const conexion = autenticado;
    const servidor = crearServidorMcp({
      actor: conexion.actor,
      consultarCalendarioFeriados: dependencias.consultarCalendarioFeriados,
      auditar: (operacion, resultado) => dependencias.auditar(conexion, operacion, resultado, randomUUID()),
      registrarLecturasAdicionales: dependencias.registrarLecturasAdicionales,
      conexionId: conexion.conexionId,
      puedeEscribir: conexion.puedeEscribir,
      guardarDiaCalendarioMcp: dependencias.guardarDiaCalendarioMcp,
      corregirDiaCalendarioMcp: dependencias.corregirDiaCalendarioMcp,
      eliminarDiaCalendarioMcp: dependencias.eliminarDiaCalendarioMcp,
      guardarHorasMcp: dependencias.guardarHorasMcp,
      guardarHorasAdicionalesMcp: dependencias.guardarHorasAdicionalesMcp,
      registrarFaltaMcp: dependencias.registrarFaltaMcp,
      revisarJustificacionMcp: dependencias.revisarJustificacionMcp,
      cancelarSolicitudVacacionesMcp: dependencias.cancelarSolicitudVacacionesMcp,
      crearEmpleadoMcp: dependencias.crearEmpleadoMcp,
      editarEmpleadoMcp: dependencias.editarEmpleadoMcp,
      cambiarUnidadEmpleadoMcp: dependencias.cambiarUnidadEmpleadoMcp,
      cambiarCategoriaEmpleadoMcp: dependencias.cambiarCategoriaEmpleadoMcp,
      guardarHorarioMcp: dependencias.guardarHorarioMcp,
      agregarExcepcionHorarioMcp: dependencias.agregarExcepcionHorarioMcp,
      quitarExcepcionHorarioMcp: dependencias.quitarExcepcionHorarioMcp,
      solicitarVacacionesMcp: dependencias.solicitarVacacionesMcp,
      aprobarSolicitudVacacionesMcp: dependencias.aprobarSolicitudVacacionesMcp,
      rechazarSolicitudVacacionesMcp: dependencias.rechazarSolicitudVacacionesMcp,
      prepararBajaMcp: dependencias.prepararBajaMcp,
      ejecutarBajaMcp: dependencias.ejecutarBajaMcp,
      prepararRegistroSancionMcp: dependencias.prepararRegistroSancionMcp,
      ejecutarRegistroSancionMcp: dependencias.ejecutarRegistroSancionMcp,
      prepararAnulacionSancionMcp: dependencias.prepararAnulacionSancionMcp,
      ejecutarAnulacionSancionMcp: dependencias.ejecutarAnulacionSancionMcp,
      prepararConfirmacionFeriadoMcp: dependencias.prepararConfirmacionFeriadoMcp,
      ejecutarConfirmacionFeriadoMcp: dependencias.ejecutarConfirmacionFeriadoMcp,
      justificarFaltaMcp: dependencias.justificarFaltaMcp,
    });
    const transporte = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: MAX_BYTES_PETICION,
    });
    try {
      await servidor.connect(transporte);
      const respuesta = await transporte.handleRequest(peticion);
      const headers = new Headers(respuesta.headers);
      headers.set("Cache-Control", SIN_CACHE["Cache-Control"]);
      return new Response(respuesta.body, { status: respuesta.status, headers });
    } catch {
      return respuestaErrorJsonRpc(500, -32603, "Error interno.");
    } finally {
      await servidor.close().catch(() => undefined);
    }
  };
}

/**
 * Metadata del recurso protegido (RFC 9728) en la ruta well-known: documento
 * público y sin credencial. Desactivada la configuración, no se expone (404).
 */
export function crearManejadorMetadataMcp(
  obtenerConfiguracion: () => ConfiguracionMcp | null,
) {
  return async function manejarMetadata(peticion: Request): Promise<Response> {
    const configuracion = obtenerConfiguracion();
    if (!configuracion) {
      return new Response(null, { status: 404, headers: SIN_CACHE });
    }
    if (peticion.method !== "GET") {
      return new Response(null, { status: 405, headers: { ...SIN_CACHE, Allow: "GET" } });
    }
    return Response.json(documentoMetadataProtegido(configuracion), {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  };
}
