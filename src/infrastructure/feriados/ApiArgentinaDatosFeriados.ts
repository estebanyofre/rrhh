import type { FuenteFeriados } from "@/application/liquidacion/PagoDiasEspeciales";
import { DomainError } from "@/domain/shared/DomainError";
import type { TipoCalendario } from "@/domain/liquidacion/CalendarioFeriados";

/**
 * TK-103 · UC-102: adaptador HTTP de la API pública de feriados
 * (`https://api.argentinadatos.com/v1/feriados/{anio}` por defecto; la URL
 * base es configurable por `FERIADOS_API_URL`). Mapea `inamovible` y
 * `trasladable` a feriado nacional y `puente` a día no laborable; cualquier
 * otro tipo se ignora con aviso, igual que una fila sin fecha o nombre
 * válidos. Cualquier falla de red, timeout o de validación del JSON se
 * traduce al error de dominio `FER-IMPORTACION-NO-DISPONIBLE`.
 */
export const URL_BASE_FERIADOS_API_DEFAULT = "https://api.argentinadatos.com/v1/feriados";

type Buscar = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;

const TIPO_POR_TEXTO: Readonly<Record<string, TipoCalendario>> = {
  inamovible: "FERIADO_NACIONAL",
  trasladable: "FERIADO_NACIONAL",
  puente: "DIA_NO_LABORABLE",
};

const regexFecha = /^\d{4}-\d{2}-\d{2}$/;

function fechaValida(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const fecha = valor.slice(0, 10);
  if (!regexFecha.test(fecha)) return null;
  const [anio = 0, mes = 1, dia = 1] = fecha.split("-").map(Number);
  const reconstruida = new Date(Date.UTC(anio, mes - 1, dia)).toISOString().slice(0, 10);
  return reconstruida === fecha ? fecha : null;
}

export class ApiArgentinaDatosFeriados implements FuenteFeriados {
  private readonly urlBase: string;
  private readonly buscar: Buscar;
  private readonly timeoutMs: number;

  constructor(opciones: {
    readonly urlBase?: string;
    readonly buscar?: Buscar;
    readonly timeoutMs?: number;
  } = {}) {
    this.urlBase = (opciones.urlBase ?? URL_BASE_FERIADOS_API_DEFAULT).replace(/\/+$/, "");
    this.buscar = opciones.buscar ?? ((url, init) => fetch(url, init));
    this.timeoutMs = opciones.timeoutMs ?? 10_000;
  }

  async obtener(anio: number): Promise<{
    dias: { fecha: string; nombre: string; tipo: TipoCalendario }[];
    avisos: string[];
  }> {
    const controlador = new AbortController();
    const temporizador = setTimeout(() => controlador.abort(), this.timeoutMs);
    let cuerpo: unknown;
    try {
      const respuesta = await this.buscar(`${this.urlBase}/${anio}`, {
        signal: controlador.signal,
      });
      if (!respuesta.ok) {
        throw new DomainError("FER-IMPORTACION-NO-DISPONIBLE", { anio, estado: respuesta.status });
      }
      cuerpo = await respuesta.json();
    } catch (error) {
      if (error instanceof DomainError) throw error;
      throw new DomainError("FER-IMPORTACION-NO-DISPONIBLE", { anio });
    } finally {
      clearTimeout(temporizador);
    }

    const filas = Array.isArray(cuerpo)
      ? cuerpo
      : (cuerpo as { feriados?: unknown })?.feriados;
    if (!Array.isArray(filas)) {
      throw new DomainError("FER-IMPORTACION-NO-DISPONIBLE", { anio });
    }

    const dias: { fecha: string; nombre: string; tipo: TipoCalendario }[] = [];
    const avisos: string[] = [];
    for (const fila of filas) {
      const registro = (fila ?? {}) as { fecha?: unknown; nombre?: unknown; tipo?: unknown };
      const fecha = fechaValida(registro.fecha);
      const nombre = typeof registro.nombre === "string" ? registro.nombre.trim() : "";
      const tipoTexto = typeof registro.tipo === "string" ? registro.tipo.trim().toLowerCase() : "";
      const tipo = TIPO_POR_TEXTO[tipoTexto];
      if (!fecha || nombre === "") {
        avisos.push(`Se ignoró un día sin fecha o nombre válido (${String(registro.fecha ?? "sin fecha")}).`);
        continue;
      }
      if (!tipo) {
        avisos.push(`Se ignoró el día ${fecha} con tipo «${tipoTexto || "sin tipo"}».`);
        continue;
      }
      dias.push({ fecha, nombre, tipo });
    }
    dias.sort((a, b) => a.fecha.localeCompare(b.fecha));
    return { dias, avisos };
  }
}
