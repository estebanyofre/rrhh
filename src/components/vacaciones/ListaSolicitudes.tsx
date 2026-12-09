import type { SolicitudVista } from "@/application/vacaciones/ConsultarVacacionesEmpleado";

const fecha = (valor: string) => valor.split("-").reverse().join("/");

const ETIQUETAS: Record<string, string> = {
  SOLICITADA: "Solicitada",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
};

export function ListaSolicitudes({ solicitudes }: { readonly solicitudes: readonly SolicitudVista[] }) {
  if (solicitudes.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <h2 className="text-[15px] font-semibold text-text">Todavía no hay solicitudes</h2>
        <p className="mt-1 text-sm text-text-2">Cuando se pida un período de vacaciones, va a aparecer acá.</p>
      </div>
    );
  }

  return (
    <div className="@container">
      <ul aria-label="Solicitudes de vacaciones en tarjetas"
        className="divide-y rounded-lg border border-border bg-surface shadow-card @min-[52rem]:hidden">
        {solicitudes.map((solicitud) => (
          <li key={solicitud.id} className="space-y-1 p-4">
            <p className="font-semibold text-text">
              {fecha(solicitud.desde)} al {fecha(solicitud.hasta)}
            </p>
            <p className="text-sm text-text-2">
              Período {solicitud.anioPeriodo} · {solicitud.dias} días · {ETIQUETAS[solicitud.estado] ?? solicitud.estado}
            </p>
            {solicitud.comentario && <p className="text-sm text-text-2">{solicitud.comentario}</p>}
          </li>
        ))}
      </ul>
      <div tabIndex={0} role="region" aria-label="Tabla de solicitudes de vacaciones"
        className="hidden overflow-x-auto rounded-lg border border-border bg-surface shadow-card focus-visible:foco-visible @min-[52rem]:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Solicitudes de vacaciones</caption>
          <thead className="bg-surface-2 text-xs font-medium uppercase tracking-wide text-text-2">
            <tr>
              {["Desde", "Hasta", "Período", "Días", "Estado", "Comentario"].map((titulo) => (
                <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {solicitudes.map((solicitud) => (
              <tr key={solicitud.id} className="border-t border-border hover:bg-surface-2">
                <th scope="row" className="px-4 py-3 font-medium text-text">
                  <time dateTime={solicitud.desde}>{fecha(solicitud.desde)}</time>
                </th>
                <td className="px-4 py-3 text-text-2"><time dateTime={solicitud.hasta}>{fecha(solicitud.hasta)}</time></td>
                <td className="px-4 py-3 text-text-2">{solicitud.anioPeriodo}</td>
                <td className="px-4 py-3 text-text-2">{solicitud.dias}</td>
                <td className="px-4 py-3 text-text-2">{ETIQUETAS[solicitud.estado] ?? solicitud.estado}</td>
                <td className="px-4 py-3 text-text-2">{solicitud.comentario ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
