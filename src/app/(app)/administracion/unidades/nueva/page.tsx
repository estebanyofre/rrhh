import Link from "next/link";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioAltaUnidad } from "@/components/organizacion/FormularioAltaUnidad";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { guardarUnidad } from "../acciones";

export const metadata: Metadata = { title: "Nueva unidad de negocio" };

export default async function NuevaUnidadPage() {
  const { sesion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("organizacion:administrar")) return <SinPermiso />;

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/administracion/unidades" className="text-sm text-purple underline">Volver a unidades</Link>
      <EncabezadoListado
        titulo="Nueva unidad de negocio"
        descripcion="El código identifica la unidad y no se puede cambiar después del alta."
      />
      <FormularioAltaUnidad accion={guardarUnidad} />
    </section>
  );
}
