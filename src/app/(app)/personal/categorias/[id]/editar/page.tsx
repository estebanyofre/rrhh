import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioNuevoPrecio } from "@/components/personal/FormularioNuevoPrecio";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarPrecio } from "../acciones";

export const metadata: Metadata = { title: "Editar categoría" };

export default async function EditarCategoriaPage({ params }: PageProps<"/personal/categorias/[id]/editar">) {
  const { sesion, personal } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("categorias:administrar")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const categoria = await personal.consultarHistorialCategoria(usuario, idDe<"Categoria">(id));
  if (!categoria) notFound();
  const abierta = categoria.precios.some((precio) => !precio.vigenteHasta);

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/personal/categorias" className="text-sm text-purple underline">Volver a categorías</Link>
      <EncabezadoListado
        titulo="Editar categoría"
        descripcion={`${categoria.codigo} · ${categoria.nombre} · ${categoria.modalidad === "HORARIA" ? "Por hora" : "Mensual"}. El código, el nombre y la modalidad no se modifican; los cambios de precio se guardan como un nuevo período de vigencia.`}
      />
      {abierta ? (
        <FormularioNuevoPrecio accion={guardarPrecio.bind(null, id)} />
      ) : (
        <p className="max-w-xl rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          Esta categoría no tiene un precio abierto para cambiar. Revisá su historial para ver los períodos cerrados.
        </p>
      )}
    </section>
  );
}
