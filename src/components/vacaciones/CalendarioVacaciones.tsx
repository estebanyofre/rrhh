import type { CalendarioVacacionesVista } from "@/application/vacaciones/ConsultarCalendarioVacaciones";

const nombre = (s: CalendarioVacacionesVista["solicitudes"][number]) => `${s.apellido}, ${s.nombres}`;

export function CalendarioVacaciones({ dias, solicitudes, ausenciasPorDia }: {
  readonly dias: readonly string[];
  readonly solicitudes: CalendarioVacacionesVista["solicitudes"];
  readonly ausenciasPorDia: CalendarioVacacionesVista["ausenciasPorDia"];
}) {
  const empleados = [...new Map(solicitudes.map((s) => [s.empleadoId, s])).values()];
  const cantidadPorDia = new Map(ausenciasPorDia.map((d) => [d.fecha, d.cantidad]));

  if (empleados.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <h2 className="text-[15px] font-semibold text-text">Sin vacaciones en este mes</h2>
        <p className="mt-1 text-sm text-text-2">Ningún empleado tiene vacaciones solicitadas o aprobadas en el período.</p>
      </div>
    );
  }

  const estadoDelDia = (empleadoId: number, dia: string): "APROBADA" | "SOLICITADA" | null => {
    let solicitada = false;
    for (const s of solicitudes) {
      if (s.empleadoId === empleadoId && s.desde <= dia && dia <= s.hasta) {
        if (s.estado === "APROBADA") return "APROBADA";
        solicitada = true;
      }
    }
    return solicitada ? "SOLICITADA" : null;
  };

  return (
    <div tabIndex={0} role="region" aria-label="Calendario de vacaciones del mes"
      className="overflow-x-auto rounded-lg border border-border bg-surface shadow-card focus-visible:foco-visible">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">Vacaciones por empleado y día</caption>
        <thead className="bg-surface-2 text-xs font-medium uppercase tracking-wide text-text-2">
          <tr>
            <th scope="col" className="sticky left-0 bg-surface-2 px-4 py-3">Empleado</th>
            {dias.map((dia) => (
              <th key={dia} scope="col" className="px-1 py-3 text-center" title={dia}>
                {Number(dia.slice(8, 10))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {empleados.map((empleado) => (
            <tr key={empleado.empleadoId} className="border-t border-border">
              <th scope="row" className="sticky left-0 bg-surface px-4 py-3 font-medium text-text">
                {nombre(empleado)}
              </th>
              {dias.map((dia) => {
                const estado = estadoDelDia(empleado.empleadoId, dia);
                return (
                  <td key={dia} className={`px-1 py-3 text-center ${estado === "APROBADA" ? "bg-soft-green" : estado === "SOLICITADA" ? "bg-butter" : ""}`}>
                    {estado && <span className="sr-only">{estado === "APROBADA" ? "En vacaciones aprobadas" : "Vacaciones solicitadas"}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-border bg-surface-2 text-xs text-text-2">
            <th scope="row" className="sticky left-0 bg-surface-2 px-4 py-3 font-medium">Ausentes</th>
            {dias.map((dia) => (
              <td key={dia} className="px-1 py-3 text-center tabular-nums" aria-label={`${cantidadPorDia.get(dia) ?? 0} ausentes el ${dia}`}>
                {cantidadPorDia.get(dia) ?? 0}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
