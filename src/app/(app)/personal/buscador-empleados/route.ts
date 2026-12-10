import {
  esPropositoBusquedaEmpleado, type PropositoBusquedaEmpleado,
} from "@/application/personal/BuscarEmpleados";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";

/**
 * M1.1: búsqueda de empleados para los formularios que eligen un legajo.
 * Es solo lectura (por eso un Route Handler y no una Server Action): valida
 * la sesión y delega en el caso de uso, que exige el permiso del propósito
 * antes de leer. La respuesta nunca viaja a una caché compartida.
 */
export async function GET(peticion: Request) {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor) return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });

  const consulta = new URL(peticion.url).searchParams;
  const proposito = consulta.get("proposito");
  const textoPagina = consulta.get("pagina") ?? "1";
  const busqueda = consulta.get("q") ?? "";
  const pagina = /^\d+$/.test(textoPagina) ? Number(textoPagina) : Number.NaN;
  if (!esPropositoBusquedaEmpleado(proposito)
    || consulta.getAll("proposito").length !== 1
    || consulta.getAll("pagina").length > 1
    || consulta.getAll("q").length > 1
    || !Number.isSafeInteger(pagina) || pagina < 1 || pagina > 10_000
    || busqueda.length > 100) {
    return new Response(null, { status: 400, headers: { "Cache-Control": "private, no-store" } });
  }

  try {
    const resultado = await personal.buscarEmpleadosParaSeleccion(
      actor, proposito as PropositoBusquedaEmpleado, busqueda, pagina,
    );
    return Response.json(resultado, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof DomainError && ["AUT-SIN-PERMISO", "AUT-FUERA-DE-ALCANCE"].includes(error.codigo)) {
      return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }
    throw error;
  }
}
