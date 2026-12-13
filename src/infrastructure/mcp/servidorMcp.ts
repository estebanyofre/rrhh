import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { DiaCalendarioVista } from "@/application/liquidacion/CalendarioFeriados";
import { validarRangoCalendario } from "@/domain/liquidacion/CalendarioFeriados";
import { DomainError } from "@/domain/shared/DomainError";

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
  readonly consultarCalendarioFeriados: (
    actor: ContextoUsuario,
    desde: string,
    hasta: string,
  ) => Promise<readonly DiaCalendarioVista[]>;
}

export const NOMBRE_HERRAMIENTA_CALENDARIO_FERIADOS = "consultar_calendario_feriados";

/**
 * Tope inclusivo del rango consultable por MCP: un año bisiesto completo
 * (366 días), el mismo horizonte anual que muestra la pantalla de feriados.
 * Es una cota del transporte contra consultas sin límite, no una regla de
 * negocio nueva: la validez del rango sigue siendo la de `validarRangoCalendario`.
 */
export const DIAS_MAXIMOS_RANGO_FERIADOS = 366;

const DIA_MS = 86_400_000;

function errorDeHerramienta(texto: string) {
  return { isError: true, content: [{ type: "text" as const, text: texto }] };
}

export function crearServidorMcp(dependencias: DependenciasServidorMcp): McpServer {
  const servidor = new McpServer({ name: "rrhh-mcp", version: "0.1.0" });
  const { actor, consultarCalendarioFeriados } = dependencias;

  const herramienta = servidor.registerTool(
    NOMBRE_HERRAMIENTA_CALENDARIO_FERIADOS,
    {
      title: "Consultar calendario de feriados",
      description:
        "Lista los días especiales (feriados nacionales y días no laborables) del calendario " +
        "de la empresa de la conexión MCP entre dos fechas ISO inclusivas (desde y hasta, " +
        "YYYY-MM-DD), con un rango máximo de 366 días. Requiere el permiso feriados:administrar.",
      inputSchema: z.object({
        desde: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .describe("Primera fecha del rango inclusivo, en formato ISO YYYY-MM-DD."),
        hasta: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .describe("Última fecha del rango inclusivo, en formato ISO YYYY-MM-DD."),
      }),
      outputSchema: z.object({
        dias: z.array(
          z.object({
            id: z.number(),
            fecha: z.string(),
            nombre: z.string(),
            tipo: z.enum(["FERIADO_NACIONAL", "DIA_NO_LABORABLE"]),
          }),
        ),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ desde, hasta }) => {
      if (!actor.permisos.has("feriados:administrar")) {
        return errorDeHerramienta("AUT-SIN-PERMISO");
      }
      try {
        const rango = validarRangoCalendario(desde, hasta);
        const diasEntreExtremos =
          Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA_MS) + 1;
        if (!(diasEntreExtremos >= 1) || diasEntreExtremos > DIAS_MAXIMOS_RANGO_FERIADOS) {
          throw new DomainError("FER-CALENDARIO-RANGO-INVALIDO", { desde, hasta });
        }
        const dias = await consultarCalendarioFeriados(actor, rango.desde, rango.hasta);
        return {
          structuredContent: { dias },
          content: [{ type: "text" as const, text: JSON.stringify({ dias }) }],
        };
      } catch (error) {
        // Al cliente solo llega el código estable de dominio; cualquier otro
        // error se reduce a un genérico. Nunca se registra el detalle fuente.
        if (error instanceof DomainError) return errorDeHerramienta(error.codigo);
        return errorDeHerramienta("Error interno de la herramienta.");
      }
    },
  );

  // El catálogo de esta petición solo anuncia lo que el actor efectivo puede ejercer.
  if (!actor.permisos.has("feriados:administrar")) herramienta.disable();

  return servidor;
}
