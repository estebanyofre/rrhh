import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioDeposito } from "@/components/entregas/FormularioCatalogo";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { editarDeposito } from "../../acciones";

export const metadata: Metadata = { title: "Modificar depósito" };

export default async function EditarDepositoPage({ params }: PageProps<"/equipos/depositos/[id]/editar">) {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const depositos = await equipos.consultarDepositos(actor);
  const deposito = depositos.find((d) => d.id === id);
  if (!deposito) notFound();
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/equipos/depositos" className="text-sm text-purple underline">Volver a depósitos</Link>
      <EncabezadoListado titulo="Modificar depósito" descripcion={`${deposito.codigo} · Las existencias y los movimientos no cambian.`} />
      <FormularioDeposito accion={editarDeposito.bind(null, id)} inicial={{ codigo: deposito.codigo, nombre: deposito.nombre }} />
    </section>
  );
}
