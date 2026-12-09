import type { SolicitudRevisionVista } from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AccionesFila } from "@/components/ui/acciones-fila";

const fecha = (valor: string) => valor.split("-").reverse().join("/");

const ETIQUETAS: Record<string, string> = {
  SOLICITADA: "Solicitada",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
};

interface Props {
  readonly solicitudes: readonly SolicitudRevisionVista[];
  readonly pestania: string;
  readonly aprobar?: (objetivo: string, estado: EstadoConfirmacion, form: FormData) => Promise<EstadoConfirmacion>;
  readonly rechazar?: (objetivo: string, estado: EstadoConfirmacion, form: FormData) => Promise<EstadoConfirmacion>;
}

const nombre = (s: SolicitudRevisionVista) => `${s.apellido}, ${s.nombres}`;

export function ListaRevisionSolicitudes({ solicitudes, pestania, aprobar, rechazar }: Props) {
  if (solicitudes.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <h2 className="text-[15px] font-semibold text-text">Nada para mostrar acá</h2>
        <p className="mt-1 text-sm text-text-2">
          {pestania === "pendientes" ? "No hay solicitudes esperando revisión en tu alcance." : "No hay solicitudes en esta pestaña."}
        </p>
      </div>
    );
  }

  return (
    <div className="@container">
      <ul aria-label="Solicitudes de vacaciones en revisión, en tarjetas"
        className="divide-y rounded-lg border border-border bg-surface shadow-card @min-[52rem]:hidden">
        {solicitudes.map((solicitud) => (
          <li key={solicitud.id} className="space-y-2 p-4">
            <p className="font-semibold text-text">{nombre(solicitud)}</p>
            <p className="text-sm text-text-2">
              {fecha(solicitud.desde)} al {fecha(solicitud.hasta)} · {solicitud.dias} días · período {solicitud.anioPeriodo}
            </p>
            <p className="text-sm text-text-2">{ETIQUETAS[solicitud.estado] ?? solicitud.estado}{solicitud.unidad ? ` · ${solicitud.unidad}` : ""}</p>
            {solicitud.comentario && <p className="text-sm text-text-2">{solicitud.comentario}</p>}
            {solicitud.motivoRechazo && <p className="text-sm text-text-2">Motivo del rechazo: {solicitud.motivoRechazo}</p>}
            <Acciones solicitud={solicitud} pestania={pestania} aprobar={aprobar} rechazar={rechazar} />
          </li>
        ))}
      </ul>
      <div tabIndex={0} role="region" aria-label="Tabla de solicitudes de vacaciones en revisión"
        className="hidden overflow-x-auto rounded-lg border border-border bg-surface shadow-card focus-visible:foco-visible @min-[52rem]:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Solicitudes de vacaciones en revisión</caption>
          <thead className="bg-surface-2 text-xs font-medium uppercase tracking-wide text-text-2">
            <tr>
              {["Empleado", "Unidad", "Período", "Desde", "Hasta", "Días", "Estado", ...(pestania === "pendientes" && aprobar ? ["Acciones"] : [])].map((titulo) => (
                <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {solicitudes.map((solicitud) => (
              <tr key={solicitud.id} className="border-t border-border hover:bg-surface-2">
                <th scope="row" className="px-4 py-3 font-medium text-text">
                  {nombre(solicitud)} <span className="font-normal text-text-2">· {solicitud.legajo}</span>
                </th>
                <td className="px-4 py-3 text-text-2">{solicitud.unidad || "—"}</td>
                <td className="px-4 py-3 text-text-2">{solicitud.anioPeriodo}</td>
                <td className="px-4 py-3 text-text-2"><time dateTime={solicitud.desde}>{fecha(solicitud.desde)}</time></td>
                <td className="px-4 py-3 text-text-2"><time dateTime={solicitud.hasta}>{fecha(solicitud.hasta)}</time></td>
                <td className="px-4 py-3 text-text-2">{solicitud.dias}</td>
                <td className="px-4 py-3 text-text-2">
                  {ETIQUETAS[solicitud.estado] ?? solicitud.estado}
                  {solicitud.motivoRechazo && <span className="block text-xs">{solicitud.motivoRechazo}</span>}
                </td>
                {pestania === "pendientes" && aprobar && (
                  <td className="px-4 py-3"><Acciones solicitud={solicitud} pestania={pestania} aprobar={aprobar} rechazar={rechazar} /></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Acciones({ solicitud, pestania, aprobar, rechazar }: { solicitud: SolicitudRevisionVista } & Pick<Props, "pestania" | "aprobar" | "rechazar">) {
  if (pestania !== "pendientes" || !aprobar) return null;
  return (
    <AccionesFila>
      <BotonConfirmacion
        accion={aprobar.bind(null, String(solicitud.id))}
        etiqueta="Aprobar"
        titulo={`Aprobar las vacaciones de ${nombre(solicitud)}`}
        descripcion={`${solicitud.dias} días del ${fecha(solicitud.desde)} al ${fecha(solicitud.hasta)} (período ${solicitud.anioPeriodo}). Se descuentan del saldo.`}
        etiquetaConfirmar="Aprobar solicitud"
        icono="activar"
        variant="outline"
      />
      {rechazar && (
        <BotonConfirmacion
          accion={rechazar.bind(null, String(solicitud.id))}
          etiqueta="Rechazar"
          titulo={`Rechazar las vacaciones de ${nombre(solicitud)}`}
          descripcion="La solicitud queda rechazada y el empleado ve el motivo. Los días no se descuentan."
          etiquetaConfirmar="Rechazar solicitud"
          icono="anular"
        >
          <div className="space-y-1">
            <Label htmlFor={`motivo-rechazo-${solicitud.id}`}>Motivo del rechazo</Label>
            <Input id={`motivo-rechazo-${solicitud.id}`} name="motivo" type="text" required className="min-h-11" />
          </div>
        </BotonConfirmacion>
      )}
    </AccionesFila>
  );
}
