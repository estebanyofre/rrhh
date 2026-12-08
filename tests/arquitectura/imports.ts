import ts from "typescript";

export type Regla = (origen: string) => boolean;

/**
 * Orígenes de todos los imports de un archivo: estáticos, de solo tipo,
 * dinámicos y reexportaciones. Ignora los comentarios.
 *
 * Usa el analizador de TypeScript en lugar de expresiones regulares, para que
 * un import cortado en varias líneas o un `//` dentro de un texto no lo
 * confundan.
 */
export function extraerImports(fuente: string): string[] {
  return ts.preProcessFile(fuente, true, true).importedFiles.map((referencia) => referencia.fileName);
}

/** Imports que ninguna de las reglas permitidas acepta. */
export function importsFueraDe(fuente: string, permitidas: Regla[]): string[] {
  return extraerImports(fuente).filter((origen) => !permitidas.some((acepta) => acepta(origen)));
}

/** Imports que alguna de las reglas prohibidas acepta. */
export function importsProhibidos(fuente: string, prohibidas: Regla[]): string[] {
  return extraerImports(fuente).filter((origen) => prohibidas.some((rechaza) => rechaza(origen)));
}
