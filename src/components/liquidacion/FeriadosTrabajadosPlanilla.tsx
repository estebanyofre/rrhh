import {
  minutosAtribuidosPorFecha,
  type ConfirmacionFeriadoVista,
} from "@/application/liquidacion/CalendarioFeriados";

/**
 * TK-68: feriados trabajados confirmados visibles en el borrador de la
 * planilla, solo como datos de revisión (empleado incluido en la planilla,
 * fecha del feriado y minutos de esa fecha). Los minutos se atribuyen por
 * fecha calendario en application (`minutosAtribuidosPorFecha`, RN-LIQ-48):
 * un tramo que cruza la medianoche aporta a su feriado ancla solo hasta las
 * 24:00, y el resto solo cuenta en la fecha siguiente si también es un
 * feriado trabajado confirmado del mismo empleado, sin doble conteo.
 * TK-103: el pago entra como detalle separado de la línea al generar la
 * planilla (RN-LIQ-55); esta lista sigue siendo solo de revisión, sin importes
 * y sin bloquear el envío.
 * Un empleado sin línea en la planilla no aparece (sin fallback por id); la
 * empresa ya la fijan las consultas del servidor desde el actor.
 */
export function FeriadosTrabajadosPlanilla({ confirmaciones, nombresPorEmpleado }: {
  confirmaciones: readonly ConfirmacionFeriadoVista[];
  /** Empleados incluidos en la planilla, por id congelado en la línea. */
  nombresPorEmpleado: ReadonlyMap<number, string>;
}) {
  const nombreDelFeriado = new Map<string, string>();
  for (const confirmacion of confirmaciones) {
    if (!nombreDelFeriado.has(confirmacion.fecha)) {
      nombreDelFeriado.set(confirmacion.fecha, confirmacion.nombre);
    }
  }
  const filas = minutosAtribuidosPorFecha(confirmaciones)
    .filter((atribuido) => nombresPorEmpleado.has(Number(atribuido.empleadoId)))
    .map((atribuido) => ({
      clave: `${Number(atribuido.empleadoId)}|${atribuido.fecha}`,
      empleado: nombresPorEmpleado.get(Number(atribuido.empleadoId))!,
      fecha: atribuido.fecha,
      feriado: nombreDelFeriado.get(atribuido.fecha) ?? "",
      minutos: atribuido.minutos,
    }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha)
      || a.empleado.localeCompare(b.empleado, "es")
      || a.clave.localeCompare(b.clave));

  return (
    <section aria-label="Feriados trabajados confirmados" className="space-y-3 rounded-lg border border-border bg-surface p-4">
      <h2 className="font-semibold">Feriados trabajados confirmados</h2>
      <p className="text-sm text-muted-foreground">
        Datos de revisión: al generar la planilla, el trabajo confirmado en días especiales se paga
        según los porcentajes configurados; esta lista no muestra importes.
      </p>
      {filas.length === 0 ? (
        <p>Sin feriados trabajados confirmados en este período.</p>
      ) : (
        <div tabIndex={0} role="region" aria-label="Feriados trabajados confirmados por empleado" className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-left text-sm">
            <caption className="sr-only">Empleados con trabajo confirmado en días especiales del período</caption>
            <thead>
              <tr role="row">
                {["Empleado", "Fecha", "Feriado", "Minutos trabajados"].map((titulo) => (
                  <th key={titulo} role="columnheader" scope="col" className="whitespace-nowrap border-b border-border p-3">{titulo}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr key={fila.clave} role="row" className="align-top">
                  <th scope="row" role="rowheader" className="border-b border-border p-3">{fila.empleado}</th>
                  <td role="cell" className="whitespace-nowrap border-b border-border p-3">
                    <time dateTime={fila.fecha}>{fila.fecha.split("-").reverse().join("/")}</time>
                  </td>
                  <td role="cell" className="border-b border-border p-3">{fila.feriado}</td>
                  <td role="cell" className="whitespace-nowrap border-b border-border p-3 tabular-nums">{fila.minutos} min</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
