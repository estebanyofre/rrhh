import Link from "next/link";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioStock } from "@/components/entregas/FormularioStock";
import { hoyISO } from "@/components/entregas/fechas";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { moverStock } from "../../depositos/acciones";

export const metadata: Metadata = { title: "Nuevo movimiento de stock" };

export default async function NuevoMovimientoPage() {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:operar")) return <SinPermiso />;
  const [depositos, articulos] = await Promise.all([
    equipos.consultarDepositos(actor),
    equipos.consultarArticulos(actor),
  ]);
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/equipos/movimientos" className="text-sm text-purple underline">Volver a movimientos</Link>
      <EncabezadoListado
        titulo="Nuevo movimiento de stock"
        descripcion="Ingreso, ajuste con motivo o traslado entre depósitos. El saldo se actualiza en la misma operación."
      />
      <FormularioStock accion={moverStock} depositos={depositos} articulos={articulos} fechaHoy={hoyISO()} />
    </section>
  );
}
