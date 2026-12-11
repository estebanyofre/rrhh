const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function esRequestIdValido(valor: unknown): valor is string {
  return typeof valor === "string" && UUID.test(valor.trim());
}

export function generarRequestId(): string {
  return globalThis.crypto.randomUUID();
}

/** Conserva el `x-request-id` válido de la petición; si falta o no sirve, genera uno nuevo. */
export function requestIdDeEncabezados(encabezados: { get(nombre: string): string | null }): string {
  const recibido = encabezados.get("x-request-id");
  return esRequestIdValido(recibido) ? recibido.trim() : generarRequestId();
}

export function requestIdDesdeRegistro(
  registro: Record<string, string | string[] | undefined>,
): string {
  for (const [clave, valor] of Object.entries(registro)) {
    if (clave.toLowerCase() !== "x-request-id") continue;
    const primero = Array.isArray(valor) ? valor[0] : valor;
    return esRequestIdValido(primero) ? primero.trim() : generarRequestId();
  }
  return generarRequestId();
}
