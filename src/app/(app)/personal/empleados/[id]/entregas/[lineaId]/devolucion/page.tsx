import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioDevolucion } from "@/components/entregas/FormularioDevolucion";
import { hoyISO, textoDeISO } from "@/components/entregas/fechas";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { registrarDevolucion } from "../../acciones";

export const metadata = { title: "Registrar devolución" };

/** Devolución de una línea pendiente en pantalla propia (UC-50). */
export default async function DevolucionPage({ params }: PageProps<"/personal/empleados/[id]/entregas/[lineaId]/devolucion">) {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:operar")) return <SinPermiso />;
  const { id: valorEmpleado, lineaId: valorLinea } = await params;
  const empleadoId = Number(valorEmpleado);
  const lineaId = Number(valorLinea);
  if (!/^[1-9]\d*$/.test(valorEmpleado) || !/^[1-9]\d*$/.test(valorLinea)) notFound();
  const vista = await equipos.consultarLegajo(actor, idDe<"Empleado">(empleadoId));
  const linea = vista?.lineas.find((l) => l.lineaId === lineaId && l.pendiente > 0 && l.requiereDevolucion);
  if (!vista || !linea) notFound();
  const depositos = await equipos.consultarDepositos(actor);
  const ruta = `/personal/empleados/${empleadoId}`;

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <Link href={`${ruta}?vista=entregas`} className="text-sm text-purple underline">Volver a entregas y equipos</Link>
      <header className="space-y-1">
        <h1 className="text-[28px] font-semibold">Registrar devolución</h1>
        <p className="text-sm text-text-2">
          {linea.articuloNombre}{linea.varianteCodigo ? ` ${linea.varianteCodigo}` : ""}
          {linea.equipoCodigoInterno ? ` · ${linea.equipoCodigoInterno}` : ""} · Entrega del{" "}
          <time dateTime={linea.fecha}>{textoDeISO(linea.fecha)}</time> · Pendiente: {linea.pendiente}
        </p>
      </header>
      <FormularioDevolucion
        accion={registrarDevolucion.bind(null, empleadoId, lineaId)}
        pendiente={linea.pendiente}
        depositos={depositos}
        fechaHoy={hoyISO()}
      />
    </section>
  );
}
