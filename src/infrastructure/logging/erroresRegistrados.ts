/**
 * Instancias de error ya registradas en esta corrida del servidor. Evita el
 * doble registro cuando el mismo error pasa por el wrapper del contenedor y
 * después por `onRequestError` de Next.js (TK-32).
 */
const registrados = new WeakSet<object>();

export function intentarMarcarRegistrado(error: unknown): boolean {
  if (!error || (typeof error !== "object" && typeof error !== "function")) return true;
  if (registrados.has(error)) return false;
  registrados.add(error);
  return true;
}

export function yaRegistrado(error: unknown): boolean {
  return Boolean(error)
    && (typeof error === "object" || typeof error === "function")
    && registrados.has(error as object);
}
