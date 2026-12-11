import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioGenerarPlanilla } from "@/components/liquidacion/FormularioGenerarPlanilla";
import { FormularioEstadoPlanilla } from "@/components/liquidacion/FormularioEstadoPlanilla";
import { ConfirmacionPagoPlanilla } from "@/components/liquidacion/ConfirmacionPagoPlanilla";
import { PasosPlanilla, periodoPlanilla, VistaPlanilla } from "@/components/liquidacion/VistaPlanilla";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { confirmarPago, decidirPresentismoPlanilla, editarLineaBorrador, generarBorrador, transicionarBorrador } from "../acciones";

export const metadata = { title: "Detalle de planilla" };

export default async function DetallePlanillaPage({ params, searchParams }: PageProps<"/liquidacion/planillas/[periodo]">) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("planilla:leer") ||
    (!actor.permisos.has("planilla:generar") && !actor.permisos.has("planilla:devolver"))) return <SinPermiso />;
  const { periodo } = await params;
  const id = Number(periodo);
  if (!/^\d+$/.test(periodo) || !Number.isSafeInteger(id) || id < 1) notFound();
  const [planilla] = await liquidacion.consultarPlanillas(actor, idDe<"PeriodoLiquidacion">(id));
  if (!planilla) notFound();
  const { estado } = await searchParams;
  const edicion = planilla.estado === "BORRADOR" && actor.permisos.has("planilla:generar")
    ? { accion: editarLineaBorrador, formas: await liquidacion.formasPagoPlanilla(actor, idDe<"PeriodoLiquidacion">(id)) }
    : undefined;

  return (
    <section className="mx-auto min-w-0 max-w-7xl space-y-6">
      <Link href="/liquidacion/planillas" className="text-sm underline">Volver a Planillas</Link>
      <EncabezadoListado titulo={`Planilla de ${periodoPlanilla(planilla)}`} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PasosPlanilla estado={planilla.estado} />
        {actor.permisos.has("planilla:generar") && (!planilla.estado || planilla.estado === "BORRADOR") && (
          <FormularioGenerarPlanilla accion={generarBorrador} periodoId={id} generado={planilla.estado === "BORRADOR"} />
        )}
        {planilla.estado === "BORRADOR" && actor.permisos.has("planilla:enviar") && (
          <FormularioEstadoPlanilla accion={transicionarBorrador} operacion="ENVIAR" periodoId={id}
            bloqueadas={planilla.bloqueadas} pendientes={planilla.presentismosPendientes} />
        )}
        {(planilla.estado === "ENVIADA_A_FINANZAS" || planilla.estado === "PAGADA") && (
          <a className="text-sm font-semibold underline" href={`/liquidacion/planillas/${id}/excel`}>Exportar a Excel</a>
        )}
        {planilla.estado === "ENVIADA_A_FINANZAS" && actor.permisos.has("planilla:pagar") && (
          <ConfirmacionPagoPlanilla accion={confirmarPago} periodoId={id} />
        )}
      </div>
      {planilla.estado === "ENVIADA_A_FINANZAS" && actor.permisos.has("planilla:devolver") && (
        <FormularioEstadoPlanilla accion={transicionarBorrador} operacion="DEVOLVER" periodoId={id} />
      )}
      {planilla.motivoDevolucion && <p className="rounded border border-border p-3">Motivo de devolución: {planilla.motivoDevolucion}</p>}
      {planilla.pagadaEn && <p>Fecha de pago: <time dateTime={planilla.pagadaEn}>{planilla.pagadaEn.split("-").reverse().join("/")}</time></p>}
      {estado === "bloqueadas" && <Link href={`/liquidacion/planillas/${id}`} className="text-sm underline">Ver todas las líneas</Link>}
      {planilla.estado ? <VistaPlanilla planilla={planilla} edicion={edicion}
        decisionPresentismo={edicion ? decidirPresentismoPlanilla : undefined}
        soloBloqueadas={estado === "bloqueadas"} /> : <p>El período todavía no tiene una planilla generada.</p>}
    </section>
  );
}
