import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioEntrega } from "@/components/entregas/FormularioEntrega";
import { hoyISO } from "@/components/entregas/fechas";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { registrarEntrega } from "../acciones";

export const metadata = { title: "Registrar entrega" };

/** Alta de entrega desde el legajo (UC-49, RN-EQU-02). */
export default async function NuevaEntregaPage({ params }: PageProps<"/personal/empleados/[id]/entregas/nueva">) {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:operar")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const opciones = await equipos.consultarOpcionesEntrega(actor, idDe<"Empleado">(id));
  if (!opciones) notFound();
  const ruta = `/personal/empleados/${id}`;

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href={`${ruta}?vista=entregas`} className="text-sm text-purple underline">Volver a entregas y equipos</Link>
      <header className="space-y-1">
        <h1 id="titulo-entrega" className="text-[28px] font-semibold">Registrar entrega</h1>
        <p className="text-sm text-text-2">
          {opciones.nombreCompleto}. Varias líneas se guardan juntas: si una falla, no se guarda ninguna.
          {opciones.fechaEgreso ? " Este legajo tiene baja registrada: solo se aceptan fechas hasta el egreso." : ""}
        </p>
      </header>
      <FormularioEntrega
        accion={registrarEntrega.bind(null, id)}
        opciones={opciones}
        claveIdempotencia={crypto.randomUUID()}
        fechaHoy={hoyISO()}
        cancelarHref={`${ruta}?vista=entregas`}
      />
    </section>
  );
}
