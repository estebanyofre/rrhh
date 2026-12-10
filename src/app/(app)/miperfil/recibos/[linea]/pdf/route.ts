import { DomainError } from "@/domain/shared/DomainError";
import { crearReciboPdf } from "@/lib/reciboPdf";
import { crearContenedor } from "@/lib/container";

/** T7.2 · UC-38: recibo en PDF de una línea propia pagada. */
export async function GET(_peticion: Request, { params }: RouteContext<"/miperfil/recibos/[linea]/pdf">) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.empleadoId || !actor.permisos.has("planilla:leer")) {
    return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  const { linea } = await params;
  const lineaId = Number(linea);
  if (!/^[1-9]\d*$/.test(linea) || !Number.isSafeInteger(lineaId)) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  let recibo;
  try {
    recibo = await liquidacion.obtenerMiRecibo(actor, lineaId);
  } catch (error) {
    if (error instanceof DomainError) return new Response(null, { status: 403 });
    throw error;
  }
  if (!recibo) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });

  const pdf = await crearReciboPdf(recibo);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition":
        `attachment; filename="recibo-${recibo.anio}-${String(recibo.mes).padStart(2, "0")}-legajo-${recibo.legajo}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
