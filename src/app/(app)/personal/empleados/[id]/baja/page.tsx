import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioBajaEmpleado } from "@/components/personal/FormularioBajaEmpleado";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarBajaEmpleado } from "../acciones";

export const metadata: Metadata = { title: "Registrar baja" };

export default async function BajaEmpleadoPage({ params }: PageProps<"/personal/empleados/[id]/baja">) {
  const { sesion, personal, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const legajo = await personal.consultarLegajo(actor, idDe<"Empleado">(id), false);
  if (!legajo || legajo.fechaEgreso) notFound();
  // RN-EQU-07: la baja muestra los pendientes pero no los bloquea.
  const pendientes = actor.permisos.has("equipos:leer")
    ? await equipos.consultarPendientes(actor, idDe<"Empleado">(id))
    : [];

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href={`/personal/empleados/${id}`} className="text-sm text-purple underline">Volver al legajo</Link>
      <EncabezadoListado
        titulo="Registrar baja"
        descripcion={`${legajo.nombres} ${legajo.apellido} · Legajo ${legajo.legajo}. La baja no borra el legajo: cierra sus asignaciones y conserva todo el historial.`}
      />
      {pendientes.length > 0 && (
        <p className="rounded-lg bg-lavender p-4 text-sm">
          Pendiente de devolución al registrar la baja:{" "}
          {pendientes.map((l) => `${l.articuloNombre} (${l.pendiente})`).join(", ")}.
          La baja no se bloquea y lo pendiente se puede recibir después del egreso.
        </p>
      )}
      <FormularioBajaEmpleado accion={guardarBajaEmpleado.bind(null, id)} cancelarHref={`/personal/empleados/${id}`} />
    </section>
  );
}
