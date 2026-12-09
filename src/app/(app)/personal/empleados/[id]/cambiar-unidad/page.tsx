import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioCambioAsignacion } from "@/components/personal/FormularioCambioAsignacion";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarCambioUnidad } from "./acciones";

export const metadata = { title: "Cambiar unidad de negocio" };

export default async function CambiarUnidadPage({ params }: PageProps<"/personal/empleados/[id]/cambiar-unidad">) {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir") || !actor.permisos.has("personal:leer")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const legajo = await personal.consultarLegajo(actor, idDe<"Empleado">(id));
  if (!legajo) notFound();
  const opciones = legajo.fechaEgreso ? null : await personal.opcionesAltaEmpleado(actor);
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href={`/personal/empleados/${id}`} className="text-sm text-purple underline">Volver al legajo</Link>
      <header className="space-y-1">
        <h1 id="titulo-cambio-asignacion" className="text-[28px] font-semibold">Cambiar unidad de negocio</h1>
        <p className="text-sm text-text-2">{legajo.nombres} {legajo.apellido} · Legajo {legajo.legajo}</p>
      </header>
      {opciones?.unidades.length ? (
        <FormularioCambioAsignacion accion={guardarCambioUnidad.bind(null, id)} opciones={opciones.unidades} campo="unidad" />
      ) : <p className="rounded-lg border bg-surface p-5">No hay una unidad activa disponible para este cambio.</p>}
    </section>
  );
}
