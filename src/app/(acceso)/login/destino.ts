/** Evita redirecciones abiertas: solo se aceptan rutas internas. */
export function destinoSeguro(valor: unknown, porDefecto = "/"): string {
  if (typeof valor !== "string") return porDefecto;
  const limpio = valor.trim();
  if (!limpio.startsWith("/") || limpio.startsWith("//") || limpio.includes("\\")) return porDefecto;
  if (/[\u0000-\u001f]/.test(limpio)) return porDefecto;

  try {
    const url = new URL(limpio, "http://interno.local");
    if (url.origin !== "http://interno.local" || url.pathname.startsWith("//") || url.pathname === "/login") {
      return porDefecto;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return porDefecto;
  }
}
