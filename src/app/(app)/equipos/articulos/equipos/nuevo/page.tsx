import Link from "next/link";
import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioEquipo } from "@/components/entregas/FormularioCatalogo";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { registrarEquipo } from "../../acciones";

export const metadata: Metadata = { title: "Nuevo equipo" };

export default async function NuevoEquipoPage() {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return <SinPermiso />;
  const [depositos, articulos] = await Promise.all([
    equipos.consultarDepositos(actor),
    equipos.consultarArticulos(actor),
  ]);
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/equipos/articulos" className="text-sm text-purple underline">Volver a artículos y equipos</Link>
      <EncabezadoListado titulo="Nuevo equipo identificado" descripcion="El código interno es único; la serie, el IMEI, la patente o el chasis se cargan solo si el equipo los tiene." />
      <FormularioEquipo accion={registrarEquipo} articulos={articulos} depositos={depositos} />
    </section>
  );
}
