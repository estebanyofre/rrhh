import { esBloqueIndicador } from "@/application/indicadores/ConsultarIndicadores";
import { leerFiltrosIndicadores } from "@/application/indicadores/FiltrosIndicadores";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";

export async function GET(peticion: Request) {
  const { sesion, indicadores } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor) return new Response(null, { status: 403 });
  const consulta = new URL(peticion.url).searchParams;
  const bloque = consulta.get("bloque");
  if (!esBloqueIndicador(bloque) || consulta.getAll("bloque").length !== 1) {
    return new Response(null, { status: 400 });
  }
  const parametros = Object.fromEntries([...new Set(consulta.keys())].map((clave) => {
    const valores = consulta.getAll(clave);
    return [clave, valores.length === 1 ? valores[0] : valores];
  }));
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const filtros = leerFiltrosIndicadores(parametros, hoy.slice(0, 7));

  try {
    const contenido = await indicadores.exportar(actor, filtros, bloque);
    return new Response(contenido, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="indicadores-${bloque}-${filtros.desde}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof DomainError && ["AUT-SIN-PERMISO", "AUT-FUERA-DE-ALCANCE"].includes(error.codigo)) {
      return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }
    throw error;
  }
}
