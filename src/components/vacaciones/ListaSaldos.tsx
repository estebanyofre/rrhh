import type { SaldoVacacionesVista } from "@/application/vacaciones/ConsultarSaldosVacaciones";
import { ProgressBar } from "@/components/ui/progress-bar";

const nombre = (saldo: SaldoVacacionesVista) => `${saldo.apellido}, ${saldo.nombres}`;

export function ListaSaldos({ saldos, periodo }: {
  readonly saldos: readonly SaldoVacacionesVista[];
  readonly periodo: number;
}) {
  if (saldos.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <h2 className="text-[15px] font-semibold text-text">Todavía no hay saldos calculados</h2>
        <p className="mt-1 text-sm text-text-2">
          Calculá los saldos del período {periodo} para ver los días que corresponden a cada empleado.
        </p>
      </div>
    );
  }

  return (
    <div className="@container">
      <ul aria-label={`Saldos de vacaciones ${periodo} en tarjetas`}
        className="divide-y rounded-lg border border-border bg-surface shadow-card @min-[52rem]:hidden">
        {saldos.map((saldo) => (
          <li key={saldo.empleadoId} className="space-y-2 p-4">
            <p className="font-semibold text-text">{nombre(saldo)}</p>
            <p className="text-sm text-text-2">Legajo {saldo.legajo} · {saldo.aniosAntiguedad} años de antigüedad</p>
            <p className="text-sm text-text-2">
              Corresponden {saldo.diasCorresponden} días · Usados {saldo.diasUsados} · Pendientes {saldo.diasPendientes}
            </p>
            <ProgressBar valor={saldo.diasUsados} total={saldo.diasCorresponden}
              etiqueta={`Días usados por ${nombre(saldo)} en ${periodo}`} />
          </li>
        ))}
      </ul>
      <div tabIndex={0} role="region" aria-label={`Tabla de saldos de vacaciones ${periodo}`}
        className="hidden overflow-x-auto rounded-lg border border-border bg-surface shadow-card focus-visible:foco-visible @min-[52rem]:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Saldos de vacaciones del período {periodo}</caption>
          <thead className="bg-surface-2 text-xs font-medium uppercase tracking-wide text-text-2">
            <tr>
              {["Empleado", "Antigüedad", "Corresponden", "Trabajados", "Usados", "Pendientes", "Progreso"].map((titulo) => (
                <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {saldos.map((saldo) => (
              <tr key={saldo.empleadoId} className="border-t border-border hover:bg-surface-2">
                <th scope="row" className="px-4 py-3 font-medium text-text">
                  {nombre(saldo)} <span className="font-normal text-text-2">· {saldo.legajo}</span>
                </th>
                <td className="px-4 py-3 text-text-2">{saldo.aniosAntiguedad} años</td>
                <td className="px-4 py-3 text-text-2">{saldo.diasCorresponden}</td>
                <td className="px-4 py-3 text-text-2">{saldo.diasTrabajados}</td>
                <td className="px-4 py-3 text-text-2">{saldo.diasUsados}</td>
                <td className="px-4 py-3 font-medium text-text">{saldo.diasPendientes}</td>
                <td className="px-4 py-3">
                  <ProgressBar valor={saldo.diasUsados} total={saldo.diasCorresponden}
                    etiqueta={`Días usados por ${nombre(saldo)} en ${periodo}`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
