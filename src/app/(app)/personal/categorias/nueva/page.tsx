import Link from "next/link";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioCategoria } from "@/components/personal/FormularioCategoria";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { guardarCategoria } from "../acciones";

export const metadata: Metadata = { title: "Nueva categoría" };

export default async function NuevaCategoriaPage() {
  const { sesion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("categorias:administrar")) return <SinPermiso />;

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/personal/categorias" className="text-sm text-purple underline">Volver a categorías</Link>
      <EncabezadoListado
        titulo="Nueva categoría"
        descripcion="El código no se puede cambiar después del alta. El primer precio empieza el primer día de un mes."
      />
      <FormularioCategoria accion={guardarCategoria} />
    </section>
  );
}
