import Link from "next/link";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioRegistroFalta } from "@/components/disciplina/FormularioRegistroFalta";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { guardarFalta } from "../acciones";

export const metadata: Metadata = { title: "Registrar falta" };

export default async function NuevaFaltaPage() {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("faltas:registrar")) return <SinPermiso />;
  const opciones = await disciplina.opcionesRegistrarFalta(actor);

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/disciplina/faltas" className="text-sm text-purple underline">Volver a faltas</Link>
      <EncabezadoListado
        titulo="Registrar falta"
        descripcion="La falta queda sin justificar hasta que el empleado presente el certificado o RRHH la revise."
      />
      {opciones.empleados.length && opciones.tipos.length ? (
        <FormularioRegistroFalta empleados={opciones.empleados} tipos={opciones.tipos} accion={guardarFalta} />
      ) : (
        <p className="max-w-xl rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          No hay legajos o tipos de falta disponibles para registrar.
        </p>
      )}
    </section>
  );
}
