import { DomainError } from "@/domain/shared/DomainError";

/**
 * TK-76 · RN-CON-01/02: formato v1 de intercambio con el estudio (CSV con
 * `;`, encabezado fijo). El formato oficial de ARCA/LSD se adopta como
 * adaptador cuando el estudio lo confirme (ADR 0032); este formato propio
 * ya lleva empresa, período e identificadores para conciliar.
 */
export const ENCABEZADO_IMPORTACION = [
  "empresa_cuit",
  "periodo",
  "legajo",
  "neto_oficial_centavos",
  "aportes_oficial_centavos",
  "estado",
  "constancia_numero",
  "observacion",
] as const;

export type EstadoResultadoEstudio = "OK" | "RECHAZADO" | "DIFERENCIA";

export const ENCABEZADO_EXPORTACION = [
  "empresa_cuit",
  "periodo",
  "legajo",
  "empleado",
  "categoria",
  "porcentaje_rd",
  "porcentaje_mt",
  "bruta_centavos",
  "faltas_centavos",
  "aportes_centavos",
  "ajustes_centavos",
  "neto_rd_centavos",
  "monotributo_centavos",
  "neto_centavos",
] as const;

export interface LineaExportacionConciliacion {
  readonly legajo: string;
  readonly empleado: string;
  readonly categoria: string | null;
  readonly porcentajeRd: number;
  readonly porcentajeMt: number;
  readonly brutaCentavos: number;
  readonly faltasCentavos: number;
  readonly aportesCentavos: number;
  readonly ajustesCentavos: number;
  readonly netoRdCentavos: number;
  readonly monotributoCentavos: number;
  readonly netoCentavos: number;
}

export interface DatosExportacionConciliacion {
  readonly empresaCuit: string;
  readonly periodo: string;
  readonly lineas: readonly LineaExportacionConciliacion[];
}

function escaparCampo(valor: string): string {
  return /[";\r\n]/.test(valor) ? `"${valor.replaceAll('"', '""')}"` : valor;
}

/** RN-CON-01: serializa la exportación v1 (una fila por línea de la planilla). */
export function construirCsvExportacion(datos: DatosExportacionConciliacion): string {
  const filas = datos.lineas.map((linea) => [
    datos.empresaCuit,
    datos.periodo,
    linea.legajo,
    linea.empleado,
    linea.categoria ?? "",
    String(linea.porcentajeRd),
    String(linea.porcentajeMt),
    String(linea.brutaCentavos),
    String(linea.faltasCentavos),
    String(linea.aportesCentavos),
    String(linea.ajustesCentavos),
    String(linea.netoRdCentavos),
    String(linea.monotributoCentavos),
    String(linea.netoCentavos),
  ].map(escaparCampo).join(";"));
  return [[...ENCABEZADO_EXPORTACION].join(";"), ...filas, ""].join("\r\n");
}

export interface ResultadoImportado {
  readonly empresaCuit: string;
  readonly periodo: string;
  readonly legajo: string;
  readonly netoOficialCentavos: number;
  readonly aportesOficialCentavos: number | null;
  readonly estado: EstadoResultadoEstudio;
  readonly constanciaNumero: string | null;
  readonly observacion: string | null;
}

/** Parser CSV mínimo para el formato v1: separador `;`, comillas con `""` escapado, CRLF o LF. */
export function parsearCsvConciliacion(texto: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let enComillas = false;
  const cerrarCampo = () => {
    fila.push(campo);
    campo = "";
  };
  const cerrarFila = () => {
    cerrarCampo();
    if (fila.length > 1 || fila[0] !== "") filas.push(fila);
    fila = [];
  };
  for (let i = 0; i < texto.length; i += 1) {
    const caracter = texto[i] as string;
    if (enComillas) {
      if (caracter === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i += 1;
        } else {
          enComillas = false;
        }
      } else {
        campo += caracter;
      }
    } else if (caracter === '"') {
      enComillas = true;
    } else if (caracter === ";") {
      cerrarCampo();
    } else if (caracter === "\r") {
      if (texto[i + 1] === "\n") i += 1;
      cerrarFila();
    } else if (caracter === "\n") {
      cerrarFila();
    } else {
      campo += caracter;
    }
  }
  if (campo !== "" || fila.length > 0) cerrarFila();
  return filas;
}

function enteroOpcional(valor: string, numeroFila: number): number | null {
  const limpio = valor.trim();
  if (limpio === "") return null;
  if (!/^-?\d+$/.test(limpio)) throw new DomainError("CON-FILA-INVALIDA", { fila: numeroFila });
  return Number(limpio);
}

/** RN-CON-02: el archivo completo se valida antes de registrar nada. */
export function parsearResultadosImportados(texto: string): ResultadoImportado[] {
  const filas = parsearCsvConciliacion(texto);
  const encabezado = filas[0] ?? [];
  const esperado = [...ENCABEZADO_IMPORTACION];
  if (encabezado.length !== esperado.length || esperado.some((columna, i) => encabezado[i] !== columna)) {
    throw new DomainError("CON-ENCABEZADO-INVALIDO");
  }
  if (filas.length < 2) throw new DomainError("CON-SIN-RESULTADOS");
  return filas.slice(1).map((fila, indice) => {
    const numeroFila = indice + 2;
    if (fila.length !== esperado.length) throw new DomainError("CON-FILA-INVALIDA", { fila: numeroFila });
    const [empresaCuit, periodo, legajo, neto, aportes, estado, constancia, observacion] = fila as string[];
    const netoOficialCentavos = enteroOpcional(neto as string, numeroFila);
    if (netoOficialCentavos === null || (empresaCuit as string).trim() === "" || (legajo as string).trim() === "") {
      throw new DomainError("CON-FILA-INVALIDA", { fila: numeroFila });
    }
    if (estado !== "OK" && estado !== "RECHAZADO" && estado !== "DIFERENCIA") {
      throw new DomainError("CON-FILA-INVALIDA", { fila: numeroFila, estado: estado as string });
    }
    return {
      empresaCuit: (empresaCuit as string).trim(),
      periodo: (periodo as string).trim(),
      legajo: (legajo as string).trim(),
      netoOficialCentavos,
      aportesOficialCentavos: enteroOpcional(aportes as string, numeroFila),
      estado,
      constanciaNumero: (constancia as string).trim() === "" ? null : (constancia as string).trim(),
      observacion: (observacion as string).trim() === "" ? null : (observacion as string).trim(),
    };
  });
}

export type EstadoConciliacion = "CONCILIADO" | "DIFERENCIA" | "RECHAZADO";

/** RN-CON-03: OK solo concilia con el neto exactamente igual al del sistema. */
export function estadoConciliacion(
  estadoEstudio: EstadoResultadoEstudio,
  netoOficialCentavos: number,
  netoSistemaCentavos: number,
): EstadoConciliacion {
  if (estadoEstudio === "RECHAZADO") return "RECHAZADO";
  if (estadoEstudio === "OK" && netoOficialCentavos === netoSistemaCentavos) return "CONCILIADO";
  return "DIFERENCIA";
}
