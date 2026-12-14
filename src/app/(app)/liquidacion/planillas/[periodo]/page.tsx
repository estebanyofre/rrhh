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
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DomainError } from "@/domain/shared/DomainError";
import { importarResultados, registrarRectificativa } from "./conciliacion/acciones";

const formatoPesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });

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
  const { estado, errorConciliacion } = await searchParams;
  // TK-76 · UC-94/95/96: resumen de conciliación con el estudio, si el actor puede operar el módulo.
  const puedeConciliar = actor.permisos.has("conciliacion:exportar") || actor.permisos.has("conciliacion:importar");
  let conciliacion = null as Awaited<ReturnType<typeof liquidacion.consultarConciliacion>>;
  if (puedeConciliar && planilla.estado) {
    try {
      conciliacion = await liquidacion.consultarConciliacion(actor, idDe<"PeriodoLiquidacion">(id));
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
    }
  }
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
      {conciliacion && (
        <section aria-labelledby="titulo-conciliacion" className="space-y-3 border-t pt-6">
          <h2 id="titulo-conciliacion" className="text-lg font-semibold text-text">Conciliación con el estudio</h2>
          {typeof errorConciliacion === "string" && <Alerta>{errorConciliacion}</Alerta>}
          <p className="text-sm text-text-2">
            {conciliacion.ultimaExportacionVersion !== null
              ? <>Última exportación: versión {conciliacion.ultimaExportacionVersion} · huella {conciliacion.ultimaExportacionHuella?.slice(0, 12)}</>
              : "Todavía no se exportó este período para el estudio."}
          </p>
          {actor.permisos.has("conciliacion:exportar") && (
            <p>
              <a className="text-sm font-semibold underline" href={`/liquidacion/planillas/${id}/conciliacion/exportar`}>
                Exportar para el estudio (CSV v1)
              </a>
            </p>
          )}
          {actor.permisos.has("conciliacion:importar") && (
            <form action={importarResultados.bind(null, id)} encType="multipart/form-data"
              className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
              <div className="min-w-56 flex-1 space-y-1">
                <Label htmlFor="archivo-resultados">Resultados del estudio (CSV v1)</Label>
                <Input id="archivo-resultados" name="archivo" type="file" accept=".csv,text/csv" required className="min-h-11" />
              </div>
              <Button type="submit" variant="outline" className="min-h-11">Importar resultados</Button>
            </form>
          )}
          <ul className="divide-y rounded-lg border border-border bg-surface shadow-card">
            {conciliacion.lineas.map((linea) => (
              <li key={linea.legajo} className="space-y-2 p-4 text-sm text-text">
                <p>
                  <span className="font-medium">{linea.empleado}</span> · legajo {linea.legajo} · sistema{" "}
                  {linea.netoCentavos !== null ? formatoPesos.format(linea.netoCentavos / 100) : "—"} · {linea.estadoConciliacion}
                  {linea.netoOficialCentavos !== null && <> · oficial {formatoPesos.format(linea.netoOficialCentavos / 100)}</>}
                  {linea.diferenciaCentavos !== null && linea.diferenciaCentavos !== 0 && (
                    <> · diferencia {formatoPesos.format(linea.diferenciaCentavos / 100)}</>
                  )}
                  {linea.constanciaNumero && <> · constancia {linea.constanciaNumero}</>}
                  {linea.observacion && <> · {linea.observacion}</>}
                  {linea.rectificativas > 0 && <> · {linea.rectificativas} rectificativa(s)</>}
                </p>
                {actor.permisos.has("conciliacion:importar") && linea.resultadoId !== null && planilla.estado === "PAGADA" && (
                  <form action={registrarRectificativa.bind(null, id)} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="resultadoId" value={linea.resultadoId} />
                    <div className="space-y-1">
                      <Label htmlFor={`rect-importe-${linea.legajo}`}>Importe ($)</Label>
                      <Input id={`rect-importe-${linea.legajo}`} name="importe" type="number" step="0.01" required className="min-h-11 w-36" />
                    </div>
                    <div className="min-w-48 flex-1 space-y-1">
                      <Label htmlFor={`rect-motivo-${linea.legajo}`}>Motivo</Label>
                      <Input id={`rect-motivo-${linea.legajo}`} name="motivo" type="text" required className="min-h-11" />
                    </div>
                    <Button type="submit" variant="outline" size="sm" className="min-h-9">Registrar rectificativa</Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
