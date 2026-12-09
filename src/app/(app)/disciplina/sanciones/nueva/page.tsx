import Link from "next/link";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioRegistroSancion } from "@/components/disciplina/FormularioRegistroSancion";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { guardarSancion } from "../acciones";

export const metadata: Metadata = { title: "Registrar sanción" };

export default async function NuevaSancionPage() {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("sanciones:registrar")) return <SinPermiso />;
  const { empleados, niveles } = await disciplina.consultarSanciones(actor);

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/disciplina/sanciones" className="text-sm text-purple underline">Volver a sanciones</Link>
      <EncabezadoListado
        titulo="Registrar sanción"
        descripcion="El vencimiento se calcula según el nivel. La sanción queda vigente hasta que RRHH la anule con un motivo."
      />
      {empleados.length && niveles.length ? (
        <FormularioRegistroSancion empleados={empleados} niveles={niveles} accion={guardarSancion} />
      ) : (
        <p className="max-w-xl rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          No hay legajos o niveles disponibles para registrar.
        </p>
      )}
    </section>
  );
}
