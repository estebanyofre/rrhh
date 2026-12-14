import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";

interface HerramientaLectura<Esquema extends z.ZodType> {
  readonly nombre: string;
  readonly titulo: string;
  readonly descripcion: string;
  readonly entrada: Esquema;
  readonly salida?: z.ZodType<Record<string, unknown>>;
  autorizada(actor: ContextoUsuario): boolean;
  ejecutar(actor: ContextoUsuario, entrada: z.output<Esquema>): Promise<Record<string, unknown>>;
}

export type RegistrarLecturaMcp = <Esquema extends z.ZodType>(herramienta: HerramientaLectura<Esquema>) => void;

const ERROR_INTERNO = "Error interno de la herramienta.";

function errorDeHerramienta(texto: string) {
  return { isError: true, content: [{ type: "text" as const, text: texto }] };
}

export function crearRegistroLecturaMcp(
  servidor: McpServer,
  actor: ContextoUsuario,
  auditar: (operacion: string, resultado: string) => Promise<boolean>,
): RegistrarLecturaMcp {
  return <Esquema extends z.ZodType>(herramienta: HerramientaLectura<Esquema>) => {
    const registrada = servidor.registerTool<z.ZodType<Record<string, unknown>>, z.ZodType>(herramienta.nombre, {
      title: herramienta.titulo,
      description: herramienta.descripcion,
      inputSchema: herramienta.entrada,
      outputSchema: herramienta.salida,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    }, async (entrada) => {
      if (!herramienta.autorizada(actor)) return errorDeHerramienta("AUT-SIN-PERMISO");
      let salida: Record<string, unknown> | undefined;
      let resultado = "OK";
      let textoError = ERROR_INTERNO;
      try {
        // El SDK ya validó y transformó la entrada con el esquema de esta herramienta.
        salida = await herramienta.ejecutar(actor, entrada as z.output<Esquema>);
      } catch (error) {
        if (error instanceof DomainError) {
          resultado = error.codigo;
          textoError = error.codigo;
        } else {
          resultado = "ERROR_INTERNO";
        }
      }

      try {
        if (!await auditar(herramienta.nombre, resultado)) return errorDeHerramienta(ERROR_INTERNO);
      } catch {
        return errorDeHerramienta(ERROR_INTERNO);
      }
      return salida === undefined
        ? errorDeHerramienta(textoError)
        : { structuredContent: salida, content: [{ type: "text" as const, text: JSON.stringify(salida) }] };
    });
    if (!herramienta.autorizada(actor)) registrada.disable();
  };
}
