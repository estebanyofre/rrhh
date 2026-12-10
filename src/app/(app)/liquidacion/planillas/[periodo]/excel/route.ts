import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { excelPlanilla } from "@/lib/excelPlanilla";

export async function GET(_peticion: Request, { params }: RouteContext<"/liquidacion/planillas/[periodo]/excel">) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("planilla:leer") ||
    (!actor.permisos.has("planilla:generar") && !actor.permisos.has("planilla:devolver"))) {
    return new Response(null, { status: 403 });
  }
  const { periodo } = await params;
  const id = Number(periodo);
  if (!/^\d+$/.test(periodo) || !Number.isSafeInteger(id) || id < 1) return new Response(null, { status: 404 });
  const datos = await liquidacion.exportarPlanilla(actor, idDe<"PeriodoLiquidacion">(id));
  if (!datos) return new Response(null, { status: 404 });
  const archivo = await excelPlanilla(datos);
  const { anio, mes } = datos.planilla;
  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="planilla-${anio}-${String(mes).padStart(2, "0")}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
