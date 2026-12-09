import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioNombreUnidad } from "@/components/organizacion/FormularioNombreUnidad";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { guardarNombreUnidad } from "../../acciones";

export const metadata: Metadata = { title: "Editar unidad de negocio" };

export default async function EditarUnidadPage({ params }: PageProps<"/administracion/unidades/[id]/editar">) {
  const { sesion, organizacion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("organizacion:administrar")) return <SinPermiso />;

  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const unidades = await organizacion.listarUnidades(usuario);
  const unidad = unidades.find(({ id: candidata }) => candidata === id);
  if (!unidad) notFound();

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/administracion/unidades" className="text-sm text-purple underline">Volver a unidades</Link>
      <EncabezadoListado
        titulo="Editar unidad de negocio"
        descripcion="El código se conserva. Solo se puede cambiar el nombre."
      />
      <FormularioNombreUnidad unidad={unidad} accion={guardarNombreUnidad} />
    </section>
  );
}
