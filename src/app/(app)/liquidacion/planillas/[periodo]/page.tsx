import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioGenerarPlanilla } from "@/components/liquidacion/FormularioGenerarPlanilla";
import { FormularioEstadoPlanilla } from "@/components/liquidacion/FormularioEstadoPlanilla";
import { ConfirmacionPagoPlanilla } from "@/components/liquidacion/ConfirmacionPagoPlanilla";
import { FeriadosTrabajadosPlanilla } from "@/components/liquidacion/FeriadosTrabajadosPlanilla";
import { PasosPlanilla, periodoPlanilla, VistaPlanilla } from "@/components/liquidacion/VistaPlanilla";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import type { ConfirmacionFeriadoVista } from "@/application/liquidacion/CalendarioFeriados";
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
  // TK-68: en borrador y con ambos permisos se identifican los feriados
  // trabajados confirmados del período como datos de revisión (RN-LIQ-48):
  // solo consultas de la empresa activa, sin liquidar ni bloquear el envío.
  // Sin `feriados:administrar` ni siquiera se consulta (el caso de uso lo
  // exige), y fuera del borrador no se muestran.
  let feriadosTrabajados: readonly ConfirmacionFeriadoVista[] | undefined;
  if (planilla.estado === "BORRADOR" && actor.permisos.has("feriados:administrar")) {
    const mes = String(planilla.mes).padStart(2, "0");
    const ultimoDia = new Date(Date.UTC(planilla.anio, planilla.mes, 0)).getUTCDate();
    const desde = `${planilla.anio}-${mes}-01`;
    const hasta = `${planilla.anio}-${mes}-${String(ultimoDia).padStart(2, "0")}`;
    const calendario = await liquidacion.consultarCalendario(actor, desde, hasta);
    const nacionales = calendario.filter((dia) => dia.tipo === "FERIADO_NACIONAL");
    const porDia = await Promise.all(
      nacionales.map((dia) => liquidacion.consultarConfirmacionesFeriado(actor, dia.id)),
    );
    feriadosTrabajados = porDia.flat();
  }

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
      {feriadosTrabajados && (
        <FeriadosTrabajadosPlanilla confirmaciones={feriadosTrabajados}
          nombresPorEmpleado={new Map(planilla.lineas.map((linea) => [linea.empleadoId, linea.nombre]))} />
      )}
    </section>
  );
}
