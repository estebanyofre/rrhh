import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { HorasPeriodo } from "@/components/liquidacion/HorasPeriodo";
import { crearContenedor } from "@/lib/container";
import { detalleHoras, guardarHoras } from "./acciones";
import { registrarIncidencia } from "./acciones-incidencia";

export const metadata = { title: "Horas trabajadas" };

export default async function HorasPage() {
  const { sesion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("horas:cargar")) return <SinPermiso />;

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-[28px] font-semibold">Horas trabajadas</h1>
        <p className="text-sm text-text-2">
          Propuesta estimada por horario, faltas, adicionales, vacaciones y feriados. Confirmá o corregí con motivo;
          cero confirmado es distinto de pendiente y el recálculo conserva la corrección.
        </p>
        {actor.permisos.has("feriados:administrar") && (
          <p>
            <Link href="/liquidacion/feriados" className="text-sm text-purple underline">
              Calendario de feriados y confirmación de trabajo en feriados
            </Link>
          </p>
        )}
      </header>
      <HorasPeriodo accion={guardarHoras} consultarDetalle={detalleHoras}
        accionIncidencia={registrarIncidencia} />
    </section>
  );
}
