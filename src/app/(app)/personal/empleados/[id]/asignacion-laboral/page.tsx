import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioAsignacionLaboral } from "@/components/personal/FormularioAsignacionLaboral";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarAsignacionLaboral } from "./acciones";

export const metadata = { title: "Asignar régimen laboral" };

/** TK-70 · UC-82: nueva asignación laboral del legajo (RN-LAB-01/02). */
export default async function AsignacionLaboralPage({ params }: PageProps<"/personal/empleados/[id]/asignacion-laboral">) {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir") || !actor.permisos.has("personal:leer")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const legajo = await personal.consultarLegajo(actor, idDe<"Empleado">(id));
  if (!legajo) notFound();
  const establecimientos = (await personal.listarEstablecimientos(actor))
    .filter(({ activa }) => activa)
    .map(({ id: establecimientoId, nombre }) => ({ id: Number(establecimientoId), nombre }));
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href={`/personal/empleados/${id}`} className="text-sm text-purple underline">Volver al legajo</Link>
      <header className="space-y-1">
        <h1 id="titulo-asignacion-laboral" className="text-[28px] font-semibold">Asignar régimen laboral</h1>
        <p className="text-sm text-text-2">{legajo.nombres} {legajo.apellido} · Legajo {legajo.legajo}</p>
        <p className="text-sm text-text-2">
          {legajo.regimenLaboral
            ? <>Actual: {legajo.regimenLaboral}</>
            : <>Sin asignación laboral validada: el legajo sigue operable y esta carga lo regulariza.</>}
        </p>
      </header>
      <FormularioAsignacionLaboral
        accion={guardarAsignacionLaboral.bind(null, id)}
        establecimientos={establecimientos}
      />
    </section>
  );
}
