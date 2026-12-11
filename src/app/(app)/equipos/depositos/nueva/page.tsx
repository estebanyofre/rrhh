import Link from "next/link";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioDeposito } from "@/components/entregas/FormularioCatalogo";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { crearDeposito } from "../acciones";

export const metadata: Metadata = { title: "Nuevo depósito" };

export default async function NuevoDepositoPage() {
  const { sesion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return <SinPermiso />;
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/equipos/depositos" className="text-sm text-purple underline">Volver a depósitos</Link>
      <EncabezadoListado titulo="Nuevo depósito" descripcion="El código identifica al depósito dentro de la empresa." />
      <FormularioDeposito accion={crearDeposito} />
    </section>
  );
}
