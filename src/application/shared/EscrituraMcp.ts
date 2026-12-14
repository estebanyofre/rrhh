/**
 * Sello de una escritura MCP ya normalizada por el transporte. La clave de
 * idempotencia y la correlación viajan junto a la huella del payload; el
 * servidor no acepta ningún booleano del cliente como prueba de identidad.
 */
export interface SelloEscrituraMcp {
  readonly conexionId: string;
  readonly claveIdempotencia: string;
  readonly huellaPayload: string;
  readonly correlacion: string;
}
