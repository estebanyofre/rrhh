import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioGenerarPlanilla } from "@/components/liquidacion/FormularioGenerarPlanilla";
import { importePlanilla, PasosPlanilla, periodoPlanilla } from "@/components/liquidacion/VistaPlanilla";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { generarBorrador } from "./acciones";

export const metadata = { title: "Planillas" };

export default async function PlanillasPage() {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("planilla:leer") ||
    (!actor.permisos.has("planilla:generar") && !actor.permisos.has("planilla:devolver"))) return <SinPermiso />;
  const planillas = await liquidacion.consultarPlanillas(actor);

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado titulo="Planillas" descripcion="Generá y consultá la planilla de cada período de liquidación." />
      {actor.permisos.has("planilla:generar") && <FormularioGenerarPlanilla accion={generarBorrador} />}
      {planillas.length === 0 ? <p>No hay períodos de liquidación.</p> : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {planillas.map((planilla) => (
            <li key={planilla.periodoId} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <Link className="font-semibold underline" href={`/liquidacion/planillas/${planilla.periodoId}`}>
                {periodoPlanilla(planilla)}
              </Link>
              <PasosPlanilla estado={planilla.estado} />
              <span>{planilla.empleados} empleados · Neto: {importePlanilla(planilla.neto)}</span>
              <span>Líneas bloqueadas: {planilla.bloqueadas} · Con advertencia: {planilla.advertencias}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
