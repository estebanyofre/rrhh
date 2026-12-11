import type { Metadata } from "next";
import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { textoDeISO } from "@/components/entregas/fechas";
import { crearContenedor } from "@/lib/container";

export const metadata: Metadata = { title: "Renovaciones" };

/** Próximas y vencidas renovaciones de ropa y calzado (UC-52, RN-EQU-10). */
export default async function RenovacionesPage() {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:leer")) return <SinPermiso />;
  const renovaciones = await equipos.consultarRenovaciones(actor);
  const vencidas = renovaciones.filter((r) => r.vencida);
  const proximas = renovaciones.filter((r) => !r.vencida);

  const lista = (titulo: string, items: typeof renovaciones) => (
    <section aria-labelledby={`titulo-${titulo}`} className="space-y-3 rounded-lg border bg-surface p-5">
      <h2 id={`titulo-${titulo}`} className="font-semibold">{titulo}</h2>
      {items.length === 0 ? <p className="text-sm text-text-2">No hay registros en esta lista.</p> : (
        <ul className="space-y-2 text-sm">
          {items.map((r) => (
            <li key={`${r.empleadoId}-${r.articuloId}`} className="flex flex-wrap gap-x-3 rounded-md border p-3">
              <Link href={`/personal/empleados/${r.empleadoId}?vista=entregas`} className="font-medium text-purple underline">
                {r.nombreCompleto}
              </Link>
              <span className="text-text-2">Legajo {r.legajo}{r.unidadNombre ? ` · ${r.unidadNombre}` : ""}</span>
              <span>{r.articuloNombre}{r.varianteCodigo ? ` ${r.varianteCodigo}` : ""}</span>
              <span className="text-text-2">
                Última entrega <time dateTime={r.ultimaFecha}>{textoDeISO(r.ultimaFecha)}</time> ·{" "}
                Próxima <time dateTime={r.proximaRenovacion}>{textoDeISO(r.proximaRenovacion)}</time>
              </span>
              <Link href={`/personal/empleados/${r.empleadoId}/entregas/nueva`} className="text-purple underline">
                Registrar renovación
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Renovaciones"
        descripcion="Una renovación pendiente no reserva stock: se carga como entrega cuando ocurre."
      />
      {lista("Vencidas", vencidas)}
      {lista("Próximas a vencer", proximas)}
    </section>
  );
}
