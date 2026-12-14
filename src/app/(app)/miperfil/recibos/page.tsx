import { SinPermiso } from "@/components/acceso/SinPermiso";
import { importePlanilla, periodoPlanilla } from "@/components/liquidacion/VistaPlanilla";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";

export const metadata = { title: "Mis recibos" };

export default async function MisRecibosPage() {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.empleadoId || !actor.permisos.has("planilla:leer")) return <SinPermiso />;
  const recibos = await liquidacion.consultarMisRecibos(actor);
  return (
    <section className="mx-auto w-full max-w-4xl space-y-6">
      <EncabezadoListado titulo="Mis recibos" descripcion="Tus líneas de planillas pagadas y su desglose." />
      {recibos.length === 0 ? <p>No tenés recibos de planillas pagadas.</p> : (
        <div tabIndex={0} role="region" aria-labelledby="recibos-tabla" className="overflow-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <caption id="recibos-tabla" className="sr-only">Mis líneas de planillas pagadas</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="p-3">Período</th>
                <th scope="col" className="p-3">Fecha de pago</th>
                <th scope="col" className="p-3">Neto a pagar</th>
                <th scope="col" className="p-3">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {recibos.map((recibo) => (
                <tr key={recibo.id} className="align-top">
                  <th scope="row" className="p-3">{periodoPlanilla(recibo)}</th>
                  <td className="p-3 whitespace-nowrap">
                    <time dateTime={recibo.pagadaEn}>{recibo.pagadaEn.split("-").reverse().join("/")}</time>
                  </td>
                  <td className="p-3 whitespace-nowrap tabular-nums">{importePlanilla(recibo.neto)}</td>
                  <td className="p-3">
                    <details>
                      <summary className="cursor-pointer font-medium">Ver desglose</summary>
                      <p className="mt-2">{recibo.empleado} · Legajo {recibo.legajo}</p>
                      {recibo.categoria && <p>{recibo.categoria}</p>}
                      <dl className="mt-2 space-y-1">
                        {([
                          ["Remuneración bruta", recibo.bruta], ["Descuento por faltas", recibo.faltas],
                          ["Aportes", recibo.aportes], ["Ajustes", recibo.ajustes],
                          ["Neto en relación de dependencia", recibo.netoRd], ["Monotributo", recibo.monotributo],
                        ] as const).map(([nombre, valor]) => (
                          <div key={nombre} className="flex justify-between gap-3">
                            <dt>{nombre}</dt><dd className="whitespace-nowrap tabular-nums">{importePlanilla(valor)}</dd>
                          </div>
                        ))}
                      </dl>
                      {recibo.emitidoVersion != null && (
                        <p className="mt-2 text-text-2">
                          Recibo oficial versión {recibo.emitidoVersion}
                          {recibo.huella ? ` · huella ${recibo.huella.slice(0, 8)}` : ""}
                          {recibo.entregadoEn ? ` · entregado el ${recibo.entregadoEn.split("-").reverse().join("/")}` : ""}
                        </p>
                      )}
                      {recibo.conceptos.length > 0 && <ul className="mt-2 list-disc pl-4">
                        {recibo.conceptos.map((concepto) => (
                          <li key={concepto.id}>
                            {concepto.descripcion}: {importePlanilla(
                              concepto.tipo === "DESCUENTO" || concepto.tipo === "APORTE" ? -concepto.importe : concepto.importe,
                            )}
                          </li>
                        ))}
                      </ul>}
                      <p className="mt-3">
                        <a href={`/miperfil/recibos/${recibo.id}/pdf`} className="font-medium text-purple underline">
                          Descargar recibo en PDF
                        </a>
                      </p>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
