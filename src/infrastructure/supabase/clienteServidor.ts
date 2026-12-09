import { cache } from "react";
import { cookies } from "next/headers";
import { crearClienteSesion } from "./clienteSesion";

/**
 * Cliente de Supabase con las cookies de la petición. Se comparte entre la
 * carga de contexto, el inicio de sesión y el cierre, para que todos vean la
 * misma sesión y escriban las cookies en la misma respuesta.
 */
export const obtenerClienteSesion = cache(async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) return null;

  const almacen = await cookies();
  return crearClienteSesion(url, clave, {
    getAll: () => almacen.getAll(),
    setAll: (valores) => {
      try {
        for (const { name, value, options } of valores) almacen.set(name, value, options);
      } catch {
        // En un Server Component las cookies son de solo lectura.
        // El proxy ya renovó la sesión antes de renderizar.
      }
    },
  });
});
