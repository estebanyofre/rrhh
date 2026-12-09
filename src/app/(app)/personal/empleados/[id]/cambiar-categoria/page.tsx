import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioCambioAsignacion } from "@/components/personal/FormularioCambioAsignacion";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarCambioCategoria } from "./acciones";

export const metadata = { title: "Cambiar categoría" };

export default async function CambiarCategoriaPage({ params }: PageProps<"/personal/empleados/[id]/cambiar-categoria">) {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar") || !actor.permisos.has("personal:leer")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const legajo = await personal.consultarLegajo(actor, idDe<"Empleado">(id));
  if (!legajo) notFound();
  const categorias = legajo.fechaEgreso ? [] : await personal.listarCategorias(actor);
  const opciones = categorias.filter(({ activa }) => activa).map(({ id, nombre }) => ({ id, nombre }));
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href={`/personal/empleados/${id}`} className="text-sm text-purple underline">Volver al legajo</Link>
      <header className="space-y-1">
        <h1 id="titulo-cambio-asignacion" className="text-[28px] font-semibold">Cambiar categoría</h1>
        <p className="text-sm text-text-2">{legajo.nombres} {legajo.apellido} · Legajo {legajo.legajo}</p>
      </header>
      {opciones.length ? (
        <FormularioCambioAsignacion accion={guardarCambioCategoria.bind(null, id)} opciones={opciones} campo="categoria" />
      ) : <p className="rounded-lg border bg-surface p-5">No hay una categoría activa disponible para este cambio.</p>}
    </section>
  );
}
