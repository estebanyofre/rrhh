import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

/** TK-76 · UC-94: exporta la liquidación del período para el estudio (CSV v1 versionado). */
export async function GET(_peticion: Request, { params }: { params: Promise<{ periodo: string }> }) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conciliacion:exportar")) {
    return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  const { periodo } = await params;
  const id = Number(periodo);
  if (!/^\d+$/.test(periodo) || !Number.isSafeInteger(id) || id < 1) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  try {
    const exportacion = await liquidacion.exportarConciliacion(actor, idDe<"PeriodoLiquidacion">(id));
    return new Response(exportacion.contenido, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportacion.nombreArchivo}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const estado = error.codigo === "CON-PERIODO-NO-ENCONTRADO" ? 404 : error.codigo === "REC-CONTENIDO-INCOMPLETO" ? 409 : 403;
    return new Response(null, { status: estado, headers: { "Cache-Control": "private, no-store" } });
  }
}
