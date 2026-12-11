import type { PlanillaVista } from "@/application/liquidacion/PlanillaVista";
import { FormularioDecisionPresentismo, type AccionDecisionPresentismo } from "./FormularioDecisionPresentismo";
import { FormulariosLineaPlanilla, type AccionLinea } from "./FormulariosLineaPlanilla";

const moneda = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
export const importePlanilla = (valor: number | null) => valor === null ? "—" : moneda.format(valor);
export const periodoPlanilla = ({ anio, mes }: Pick<PlanillaVista, "anio" | "mes">) =>
  `${String(mes).padStart(2, "0")}/${anio}`;

const pasos = [
  ["BORRADOR", "Borrador"], ["ENVIADA_A_FINANZAS", "Enviada a Finanzas"], ["PAGADA", "Pagada"],
] as const;
const alertas: Readonly<Record<string, string>> = {
  SIN_CATEGORIA: "Sin categoría vigente", SIN_PRECIO: "Sin precio vigente", SIN_HORAS: "Sin horas cargadas",
  SIN_CUIT_CUIL: "Falta el CUIT/CUIL", SIN_DATOS_PAGO: "Falta el CBU o alias",
  FALTAS_PENDIENTES: "Faltas pendientes de revisión", NETO_NEGATIVO: "Neto a pagar negativo",
  BAJA_EN_PERIODO: "Baja en el período", PRECIO_CAMBIO_EN_PERIODO: "Cambio de precio en el período",
};

export function PasosPlanilla({ estado }: { estado: PlanillaVista["estado"] }) {
  if (!estado) return <span>Sin generar</span>;
  return (
    <ol aria-label="Estado de la planilla" className="flex flex-wrap gap-2 text-sm">
      {pasos.map(([codigo, nombre]) => (
        <li key={codigo} aria-current={codigo === estado ? "step" : undefined}
          className={codigo === estado ? "rounded bg-accent px-2 py-1 font-semibold" : "px-2 py-1 text-muted-foreground"}>
          {nombre}
        </li>
      ))}
    </ol>
  );
}

export function VistaPlanilla({ planilla, edicion, decisionPresentismo, soloBloqueadas = false }: {
  planilla: PlanillaVista;
  edicion?: { accion: AccionLinea; formas: { id: number; nombre: string }[] };
  decisionPresentismo?: AccionDecisionPresentismo;
  soloBloqueadas?: boolean;
}) {
  const lineas = soloBloqueadas ? planilla.lineas.filter((linea) => linea.estado === "BLOQUEADA") : planilla.lineas;
  const totales = [
    ["Neto a pagar", planilla.neto], ["Neto en relación de dependencia", planilla.netoRd],
    ["Monotributo", planilla.monotributo], ["Costo laboral", planilla.costo],
  ] as const;
  return (
    <>
      <p className="rounded-lg border border-border bg-surface p-4 font-medium">
        Líneas bloqueadas: {planilla.bloqueadas} · Con advertencia: {planilla.advertencias}
        {planilla.presentismosPendientes > 0 && (
          <> · Presentismos por decidir: {planilla.presentismosPendientes}</>
        )}
      </p>
      <dl className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {totales.map(([nombre, valor]) => (
          <div key={nombre} className="rounded-lg border border-border bg-surface p-4">
            <dt className="text-sm text-muted-foreground">{nombre}</dt>
            <dd className="mt-1 font-semibold tabular-nums">{importePlanilla(valor)}</dd>
          </div>
        ))}
      </dl>
      {!lineas.length ? <p>{soloBloqueadas ? "No hay líneas bloqueadas." : "No hay empleados activos en el período."}</p> : (
        <div tabIndex={0} role="region" aria-label="Líneas de planilla" className="rounded-lg border border-border md:max-h-[65vh] md:overflow-auto">
          <table role="table" className="w-full border-separate border-spacing-0 text-left text-sm max-md:block">
            <caption className="sr-only">Líneas de planilla y desglose</caption>
            <thead role="rowgroup" className="bg-surface max-md:sr-only md:sticky md:top-0 md:z-10">
              <tr role="row">{["Empleado", "Categoría y forma de pago", "Aportes", "Neto RD", "Monotributo", "Neto a pagar", "Estado y desglose"].map((titulo, i) =>
                <th key={titulo} role="columnheader" scope="col" className={`whitespace-nowrap border-b border-border p-3 ${
                  i >= 2 && i <= 4 ? "hidden lg:table-cell" : ""
                }`}>{titulo}</th>)}</tr>
            </thead>
            <tbody role="rowgroup" className="max-md:block max-md:space-y-3 max-md:p-3">
              {lineas.map((linea) => (
                <tr key={linea.empleadoId} role="row" className="align-top max-md:block max-md:rounded-lg max-md:border max-md:border-border max-md:bg-surface">
                  <th scope="row" role="rowheader" className="border-b border-border bg-surface p-3 max-md:block md:sticky md:left-0">
                    {linea.nombre}<span className="block font-normal text-muted-foreground">{linea.legajo} · {linea.unidad}</span>
                  </th>
                  <td role="cell" className="border-b border-border p-3 max-md:block">{linea.categoria ?? "—"}<br />RD {linea.rd}% / MT {linea.mt}%</td>
                  {[linea.aportes, linea.netoRd, linea.monotributo, linea.neto].map((valor, indice) =>
                    <td key={indice} role="cell" className={`whitespace-nowrap border-b border-border p-3 tabular-nums ${
                      indice < 3 ? "hidden lg:table-cell" : "max-md:block md:text-right"
                    }`}>
                      {indice === 3 && <span aria-hidden="true" className="md:hidden">Neto a pagar: </span>}{importePlanilla(valor)}
                    </td>)}
                  <td role="cell" className="min-w-56 p-3 max-md:block md:border-b md:border-border">
                    <details>
                      <summary className="min-h-11 cursor-pointer py-2 font-medium">
                        {linea.estado === "BLOQUEADA" ? "Bloqueada" : linea.estado === "ADVERTENCIA" ? "Con advertencia" : "Sin alertas"} · Ver desglose
                      </summary>
                      {linea.alertas.length > 0 && <ul className="my-2 list-disc pl-4">{linea.alertas.map((codigo) =>
                        <li key={codigo}>{alertas[codigo] ?? codigo}</li>)}</ul>}
                      <dl className="mt-2 space-y-1">
                        {([["Aportes", linea.aportes], ["Neto RD", linea.netoRd], ["Monotributo", linea.monotributo]] as const)
                          .map(([nombre, valor]) => <div key={nombre} className="flex justify-between gap-2 lg:hidden"><dt>{nombre}</dt><dd>{importePlanilla(valor)}</dd></div>)}
                        {([["Remuneración bruta", linea.bruta], ["Descuento por faltas", linea.faltas],
                          ["Contribuciones", linea.contribuciones], ["Ajustes", linea.ajustes], ["Costo laboral", linea.costo]] as const)
                          .map(([nombre, valor]) => <div key={nombre} className="flex justify-between gap-2"><dt>{nombre}</dt><dd>{importePlanilla(valor)}</dd></div>)}
                      </dl>
                      {linea.detalles.length > 0 && <ul className="mt-2 list-disc pl-4">{linea.detalles.map((detalle) => (
                        <li key={detalle.id}>{detalle.descripcion}: {importePlanilla(detalle.tipo === "DESCUENTO" ? -detalle.importe : detalle.importe)}</li>
                      ))}</ul>}
                      {linea.presentismo && (
                        <section aria-label="Propuesta de presentismo" className="mt-3 space-y-1 rounded border border-border p-3">
                          <p className="font-medium">Presentismo: {linea.presentismo.estado === "APLICADO" ? "Aplicado"
                            : linea.presentismo.estado === "DESCARTADO" ? "Descartado" : "Pendiente de decisión"}</p>
                          <dl className="space-y-1 text-sm">
                            <div className="flex justify-between gap-2"><dt>Regla</dt>
                              <dd>{linea.presentismo.forma === "FIJO"
                                ? `Monto fijo ${importePlanilla((linea.presentismo.montoCentavos ?? 0) / 100)}`
                                : `${(linea.presentismo.tasa ?? 0) / 1000} %`}
                                {" · "}{linea.presentismo.base === "SALARIO_BASICO" ? "Salario básico" : "Bruto sin faltas"}
                                {` · desde ${linea.presentismo.vigenciaUsada.split("-").reverse().join("/")}`}</dd></div>
                            <div className="flex justify-between gap-2"><dt>Faltas computadas</dt>
                              <dd>{linea.presentismo.faltasInjustificadas} injustificadas · {linea.presentismo.faltasJustificadas} justificadas o pendientes</dd></div>
                            <div className="flex justify-between gap-2"><dt>Días</dt>
                              <dd>{linea.presentismo.diasTrabajados} trabajados de {linea.presentismo.diasProgramados} programados</dd></div>
                            <div className="flex justify-between gap-2"><dt>Importe sugerido</dt>
                              <dd>{importePlanilla(linea.presentismo.importeCentavos / 100)}</dd></div>
                          </dl>
                          {linea.presentismo.avisado && (
                            <p role="status" className="text-sm font-medium text-amber-800 dark:text-amber-200">
                              La propuesta cambió desde la decisión anterior: volvió a pendiente.
                            </p>
                          )}
                          {edicion && decisionPresentismo && planilla.planillaId !== null && (
                            <FormularioDecisionPresentismo
                              planillaId={planilla.planillaId} periodoId={planilla.periodoId}
                              empleadoId={linea.empleadoId} estado={linea.presentismo.estado}
                              accion={decisionPresentismo} />
                          )}
                        </section>
                      )}
                      {edicion && <FormulariosLineaPlanilla accion={edicion.accion} periodoId={planilla.periodoId}
                        empleadoId={linea.empleadoId} formas={edicion.formas} />}
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
