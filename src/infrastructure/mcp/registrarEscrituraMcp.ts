import { createHash, randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import { DomainError } from "@/domain/shared/DomainError";

/** El sello es el tipo compartido de la capa de aplicación; aquí solo se reexporta para el contrato de este registrador. */
export type { SelloEscrituraMcp };

export interface ActorEscrituraMcp {
  readonly actor: ContextoUsuario;
  readonly conexionId: string;
  readonly puedeEscribir: boolean;
}

interface HerramientaEscritura<Esquema extends z.ZodType, Salida extends Record<string, unknown>> {
  readonly nombre: string;
  readonly titulo: string;
  readonly descripcion: string;
  readonly destructiva: boolean;
  readonly entrada: Esquema;
  readonly salida?: z.ZodType<Salida>;
  autorizada(actor: ContextoUsuario): boolean;
  claveIdempotencia(entrada: z.output<Esquema>): string;
  payloadCanonico(entrada: z.output<Esquema>): unknown;
  ejecutar(
    actor: ContextoUsuario,
    entrada: z.output<Esquema>,
    sello: SelloEscrituraMcp,
  ): Promise<{ resultado: Salida; repetida: boolean }>;
}

export type RegistrarEscrituraMcp = <Esquema extends z.ZodType, Salida extends Record<string, unknown>>(
  herramienta: HerramientaEscritura<Esquema, Salida>,
) => void;

const ERROR_INTERNO = "Error interno de la herramienta.";
const RESULTADO_ERROR_INTERNO = "ERROR_INTERNO";
const CLAVE_IDEMPOTENCIA_VALIDA = /^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$/;

function errorDeHerramienta(texto: string) {
  return { isError: true, content: [{ type: "text" as const, text: texto }] };
}

/**
 * Auditoría best-effort para los fallos previos o ajenos a la transacción de
 * escritura: nunca propaga su propio fallo (el llamador sigue devolviendo el
 * error pensado) y nunca recibe entrada ni sello, solo operación, resultado
 * y correlación. En el éxito no se audita acá: la operación atómica audita en
 * su transacción con el sello recibido.
 */
async function auditarBestEffort(
  auditar: (operacion: string, resultado: string, correlacion: string) => Promise<boolean>,
  operacion: string,
  resultado: string,
  correlacion: string,
): Promise<void> {
  try {
    await auditar(operacion, resultado, correlacion);
  } catch {
    return;
  }
}

/**
 * Copia canónica para la huella: claves ordenadas recursivamente, orden de
 * los arrays tal cual la entrada (sin reordenar) y `undefined` omitido en
 * objetos. Lo no representable en JSON (bigint, función, símbolo, circular)
 * lanza, para que el llamador lo trate como error interno sin ejecutar.
 */
function valorCanonico(valor: unknown, ancestros: Set<object>): unknown {
  if (valor === undefined) return undefined;
  if (
    valor === null
    || typeof valor === "string"
    || typeof valor === "boolean"
    || typeof valor === "number"
  ) {
    return valor;
  }
  if (typeof valor !== "object") throw new Error("Payload MCP no canonizable.");
  if (valor instanceof Date) return valor.toISOString();
  if (ancestros.has(valor)) throw new Error("Payload MCP no canonizable.");
  ancestros.add(valor);
  try {
    if (Array.isArray(valor)) return valor.map((item) => valorCanonico(item, ancestros));
    const registro = valor as Record<string, unknown>;
    const canonico: Record<string, unknown> = {};
    for (const clave of Object.keys(registro).sort()) {
      const item = registro[clave];
      if (item !== undefined) canonico[clave] = valorCanonico(item, ancestros);
    }
    return canonico;
  } finally {
    ancestros.delete(valor);
  }
}

function huellaPayloadCanonico(payload: unknown): string {
  const texto = JSON.stringify(valorCanonico(payload, new Set()));
  if (texto === undefined) throw new Error("Payload MCP no canonizable.");
  return createHash("sha256").update(texto, "utf8").digest("hex");
}

/**
 * Registro de herramientas MCP de escritura (TK-89).
 *
 * Registra siempre la herramienta (el anuncio queda estable), pero la
 * deshabilita cuando la conexión no puede escribir o el actor no está
 * autorizado para esa herramienta. La invocación vuelve a verificar ambas
 * cosas antes de ejecutar: una denegada por anuncio devuelve
 * `AUT-SIN-PERMISO` sin ejecutar y sin auditar (decisión TK-89: no auditar
 * las denegadas por anuncio). Nunca se loguea la entrada ni el sello.
 */
export function crearRegistroEscrituraMcp(
  servidor: McpServer,
  actorMcp: ActorEscrituraMcp,
  auditar: (operacion: string, resultado: string, correlacion: string) => Promise<boolean>,
): RegistrarEscrituraMcp {
  return <Esquema extends z.ZodType, Salida extends Record<string, unknown>>(
    herramienta: HerramientaEscritura<Esquema, Salida>,
  ) => {
    const registrada = servidor.registerTool<z.ZodType<Record<string, unknown>>, z.ZodType>(herramienta.nombre, {
      title: herramienta.titulo,
      description: herramienta.descripcion,
      inputSchema: herramienta.entrada,
      outputSchema: herramienta.salida,
      annotations: {
        readOnlyHint: false,
        destructiveHint: herramienta.destructiva,
        idempotentHint: true,
        openWorldHint: false,
      },
    }, async (entrada) => {
      const correlacion = randomUUID();
      const entradaTipada = entrada as z.output<Esquema>;

      let anunciada: boolean;
      try {
        anunciada = actorMcp.puedeEscribir && herramienta.autorizada(actorMcp.actor);
      } catch {
        await auditarBestEffort(auditar, herramienta.nombre, RESULTADO_ERROR_INTERNO, correlacion);
        return errorDeHerramienta(ERROR_INTERNO);
      }
      // Denegada por anuncio (sin escritura o sin autorización): ni ejecutar ni auditar.
      if (!anunciada) return errorDeHerramienta("AUT-SIN-PERMISO");

      let sello: SelloEscrituraMcp;
      try {
        const claveIdempotencia = herramienta.claveIdempotencia(entradaTipada);
        if (typeof claveIdempotencia !== "string" || !CLAVE_IDEMPOTENCIA_VALIDA.test(claveIdempotencia)) {
          throw new Error("Clave de idempotencia MCP invalida.");
        }
        const huellaPayload = huellaPayloadCanonico(herramienta.payloadCanonico(entradaTipada));
        sello = { conexionId: actorMcp.conexionId, claveIdempotencia, huellaPayload, correlacion };
      } catch (error) {
        if (error instanceof DomainError) {
          await auditarBestEffort(auditar, herramienta.nombre, error.codigo, correlacion);
          return errorDeHerramienta(error.codigo);
        }
        await auditarBestEffort(auditar, herramienta.nombre, RESULTADO_ERROR_INTERNO, correlacion);
        return errorDeHerramienta(ERROR_INTERNO);
      }

      try {
        // El SDK ya validó y transformó la entrada con el esquema de esta herramienta.
        const respuesta = await herramienta.ejecutar(actorMcp.actor, entradaTipada, sello);
        if (
          respuesta === null
          || typeof respuesta !== "object"
          || Array.isArray(respuesta)
          || respuesta.resultado === null
          || typeof respuesta.resultado !== "object"
          || Array.isArray(respuesta.resultado)
          || typeof respuesta.repetida !== "boolean"
        ) {
          throw new Error("Respuesta de escritura MCP invalida.");
        }
        const salida: Record<string, unknown> = { ...respuesta.resultado, repetida: respuesta.repetida };
        return {
          structuredContent: salida,
          content: [{ type: "text" as const, text: JSON.stringify(salida) }],
        };
      } catch (error) {
        if (error instanceof DomainError) {
          await auditarBestEffort(auditar, herramienta.nombre, error.codigo, correlacion);
          return errorDeHerramienta(error.codigo);
        }
        await auditarBestEffort(auditar, herramienta.nombre, RESULTADO_ERROR_INTERNO, correlacion);
        return errorDeHerramienta(ERROR_INTERNO);
      }
    });

    let anunciadaAlRegistrar = false;
    try {
      anunciadaAlRegistrar = actorMcp.puedeEscribir && herramienta.autorizada(actorMcp.actor);
    } catch {
      anunciadaAlRegistrar = false;
    }
    if (!anunciadaAlRegistrar) registrada.disable();
  };
}
