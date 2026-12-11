import Link from "next/link";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioArticulo } from "@/components/entregas/FormularioCatalogo";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { guardarArticulo } from "../acciones";

export const metadata: Metadata = { title: "Nuevo artículo" };

export default async function NuevoArticuloPage() {
  const { sesion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return <SinPermiso />;
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/equipos/articulos" className="text-sm text-purple underline">Volver a artículos y equipos</Link>
      <EncabezadoListado titulo="Nuevo artículo" descripcion="El código interno identifica al artículo y no se cambia después." />
      <FormularioArticulo accion={guardarArticulo} />
    </section>
  );
}
