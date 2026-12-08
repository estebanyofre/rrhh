/**
 * Una regla de negocio que no se cumple.
 *
 * `codigo` es estable y viaja hasta la interfaz, que lo convierte en un
 * mensaje. `parametros` permite armar ese mensaje con los datos del caso.
 * Los códigos se listan en docs/02-diseno-entidades.md, por contexto.
 */
export class DomainError extends Error {
  constructor(
    readonly codigo: string,
    readonly parametros: Record<string, string | number> = {},
    mensaje: string = codigo,
  ) {
    super(mensaje);
    this.name = "DomainError";
  }
}
