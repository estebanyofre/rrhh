import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type {
  DiaCalendarioNuevo, DiaCalendarioVista, ResultadoGuardadoDiaMcp,
} from "@/application/liquidacion/CalendarioFeriados";
import { validarDiaCalendario, validarRangoCalendario } from "@/domain/liquidacion/CalendarioFeriados";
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

  if (dependencias.guardarDiaCalendarioMcp) {
    const guardarDia = dependencias.guardarDiaCalendarioMcp;
    const registrarEscritura = crearRegistroEscrituraMcp(
      servidor,
      {
        actor,
        conexionId: dependencias.conexionId ?? "",
        puedeEscribir: dependencias.puedeEscribir === true,
      },
      dependencias.auditar,
    );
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
        claveIdempotencia: z.string()
          .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$/)
          .describe("Clave estable de 8 a 128 caracteres para reintentos seguros."),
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

  dependencias.registrarLecturasAdicionales?.(registrar);
  return servidor;
}
