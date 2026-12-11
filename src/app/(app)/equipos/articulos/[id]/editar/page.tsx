import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioArticulo } from "@/components/entregas/FormularioCatalogo";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { guardarArticulo } from "../../acciones";

export const metadata: Metadata = { title: "Modificar artículo" };

export default async function EditarArticuloPage({ params }: PageProps<"/equipos/articulos/[id]/editar">) {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const articulos = await equipos.consultarArticulos(actor);
  const articulo = articulos.find((a) => a.id === id);
  if (!articulo) notFound();
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/equipos/articulos" className="text-sm text-purple underline">Volver a artículos y equipos</Link>
      <EncabezadoListado
        titulo="Modificar artículo"
        descripcion={`${articulo.codigo} · Cambiar el catálogo no modifica las entregas anteriores, que conservan el nombre y las condiciones aplicadas.`}
      />
      <FormularioArticulo accion={guardarArticulo} inicial={articulo} />
    </section>
  );
}
