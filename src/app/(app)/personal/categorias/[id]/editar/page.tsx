import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioEditarCategoria } from "@/components/personal/FormularioEditarCategoria";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarEdicion } from "../acciones";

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
  const abierto = categoria.precios.find((precio) => !precio.vigenteHasta);

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href={`/personal/categorias/${id}`} className="text-sm text-purple underline">Volver al historial</Link>
      <EncabezadoListado
        titulo="Editar categoría"
        descripcion={`${categoria.codigo} · ${categoria.modalidad === "HORARIA" ? "Por hora" : "Mensual"}. El código y la modalidad no se modifican. Acá corregís el nombre y el precio vigente; un precio cerrado o ya usado en una planilla no se puede corregir, pero el nombre sí se guarda por separado. Para un nuevo precio, usá el historial.`}
      />
      <FormularioEditarCategoria
        accion={guardarEdicion.bind(null, id)}
        cancelarHref={`/personal/categorias/${id}`}
        nuevoPrecioHref={`/personal/categorias/${id}#nuevo-precio`}
        iniciales={{
          nombre: categoria.nombre,
          precio: abierto
            ? { importe: abierto.importe.replace(".", ","), vigenteDesde: abierto.vigenteDesde.split("-").reverse().join("/"), enUso: abierto.enUso }
            : null,
        }}
      />
    </section>
  );
}
