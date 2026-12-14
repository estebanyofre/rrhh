import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioAsignacionLaboral } from "@/components/personal/FormularioAsignacionLaboral";
import { FormularioValidacionServicio } from "@/components/personal/FormularioValidacionServicio";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarAsignacionLaboral, guardarValidacionServicio } from "./acciones";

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
      <section aria-labelledby="titulo-validacion-servicio" className="space-y-3 border-t pt-6">
        <h2 id="titulo-validacion-servicio" className="text-xl font-semibold">Validación de servicio independiente</h2>
        <p className="text-sm text-text-2">
          Forma de pago actual: {legajo.formaPago ?? "—"}
          {(legajo.porcentajeMt ?? 0) > 0 && (
            <> · Monotributo {(legajo.porcentajeMt ?? 0).toLocaleString("es-AR")}%</>
          )}
          {legajo.servicioValidado
            ? " · Validación vigente registrada."
            : (legajo.porcentajeMt ?? 0) > 0
              ? " · Sin validación vigente: las próximas liquidaciones con esta forma se bloquean (RN-MIX-02)."
              : " · Sin validación (no hace falta mientras la forma sea 100 % dependencia)."}
        </p>
        <FormularioValidacionServicio accion={guardarValidacionServicio.bind(null, id)} />
      </section>
    </section>
  );
}
