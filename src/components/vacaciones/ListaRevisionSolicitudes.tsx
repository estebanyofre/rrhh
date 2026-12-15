"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { CircleCheck } from "lucide-react";
import type { SolicitudRevisionVista } from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";
import { AccionesFila } from "@/components/ui/acciones-fila";

const fecha = (valor: string) => valor.split("-").reverse().join("/");

const hoyISO = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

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

/**
 * UC-25 · RN-VAC-15 (M3.1): la aprobación tiene su diálogo a nivel de la
 * lista, no de la fila: al aprobar, el re-render deja la fila afuera y un
 * diálogo por fila se desmontaría debajo de la advertencia de cobertura.
 */
export function ListaRevisionSolicitudes({ solicitudes, pestania, aprobar, rechazar }: Props) {
  const [objetivo, setObjetivo] = useState<SolicitudRevisionVista | null>(null);
  const conAprobacion = pestania === "pendientes" && aprobar !== undefined;

  const aprobarBoton = (solicitud: SolicitudRevisionVista) =>
    conAprobacion ? (
      <Button type="button" variant="outline" size="sm" className="min-h-9 gap-1.5"
        onClick={() => setObjetivo(solicitud)}>
        <CircleCheck size={16} aria-hidden="true" /> Aprobar
      </Button>
    ) : null;

  return (
    <>
      {solicitudes.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
          <h2 className="text-[15px] font-semibold text-text">Nada para mostrar acá</h2>
          <p className="mt-1 text-sm text-text-2">
            {pestania === "pendientes" ? "No hay solicitudes esperando revisión en tu alcance." : "No hay solicitudes en esta pestaña."}
          </p>
        </div>
      ) : (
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
                <Acciones solicitud={solicitud} pestania={pestania} aprobarBoton={aprobarBoton} rechazar={rechazar} />
              </li>
            ))}
          </ul>
          <div tabIndex={0} role="region" aria-label="Tabla de solicitudes de vacaciones en revisión"
            className="hidden overflow-x-auto rounded-lg border border-border bg-surface shadow-card focus-visible:foco-visible @min-[52rem]:block">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">Solicitudes de vacaciones en revisión</caption>
              <thead className="bg-surface-2 text-xs font-medium uppercase tracking-wide text-text-2">
                <tr>
                  {["Empleado", "Unidad", "Período", "Desde", "Hasta", "Días", "Estado", ...(conAprobacion ? ["Acciones"] : [])].map((titulo) => (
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
                    {conAprobacion && (
                      <td className="px-4 py-3"><Acciones solicitud={solicitud} pestania={pestania} aprobarBoton={aprobarBoton} rechazar={rechazar} /></td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {objetivo && aprobar && (
        <DialogoAprobar key={objetivo.id} solicitud={objetivo} aprobar={aprobar} alCerrar={() => setObjetivo(null)} />
      )}
    </>
  );
}

function Acciones({ solicitud, pestania, aprobarBoton, rechazar }: {
  solicitud: SolicitudRevisionVista;
  pestania: string;
  aprobarBoton: (solicitud: SolicitudRevisionVista) => React.ReactNode;
  rechazar?: Props["rechazar"];
}) {
  if (pestania !== "pendientes") return null;
  return (
    <AccionesFila>
      {aprobarBoton(solicitud)}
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
            {/* TK-49: sin `required` nativo; el envío llega a la acción y el error en español se anuncia con role="alert" (Alerta). */}
            <Input id={`motivo-rechazo-${solicitud.id}`} name="motivo" type="text" aria-required="true" className="min-h-11" />
          </div>
        </BotonConfirmacion>
      )}
    </AccionesFila>
  );
}

function DialogoAprobar({ solicitud, aprobar, alCerrar }: {
  readonly solicitud: SolicitudRevisionVista;
  readonly aprobar: NonNullable<Props["aprobar"]>;
  readonly alCerrar: () => void;
}) {
  const [estado, confirmar, pendiente] = useActionState(aprobar.bind(null, String(solicitud.id)), {});
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    dialogo.current?.showModal();
    return () => dialogo.current?.close();
  }, []);

  // La advertencia de cobertura se muestra y no bloquea; sin advertencia (o
  // con error) el diálogo se comporta como el resto de las confirmaciones.
  const cerrar = () => { dialogo.current?.close(); alCerrar(); };

  return (
    <dialog ref={dialogo} aria-labelledby={idTitulo}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-dialog backdrop:bg-dark/30">
      <form action={confirmar} className="space-y-4 p-5">
        <h2 id={idTitulo} className="text-xl font-semibold">Aprobar las vacaciones de {nombre(solicitud)}</h2>
        <p className="text-sm text-text-2">
          {solicitud.dias} días del {fecha(solicitud.desde)} al {fecha(solicitud.hasta)} (período {solicitud.anioPeriodo}). Se descuentan del saldo.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="aviso-fecha">Aviso del inicio: fecha</Label>
            <DatePicker id="aviso-fecha" name="avisoFecha" required defaultValue={hoyISO()} className="min-h-11" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="aviso-medio">Aviso del inicio: medio</Label>
            <select id="aviso-medio" name="avisoMedio" required defaultValue="Escrita"
              className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
              <option value="Escrita">Escrita</option>
              <option value="Correo">Correo</option>
              <option value="Otro">Otro</option>
            </select>
          </div>
        </div>
        <p className="text-sm text-text-2">
          La notificación escrita debe anticiparse al menos 30 días al inicio; si es menor, se advierte sin bloquear (RN-VAC-17).
        </p>
        {estado.error && <Alerta>{estado.error}</Alerta>}
        {typeof estado.advertencia === "string" && estado.advertencia !== "" && (
          <p role="status" className="rounded-lg border border-amber-600/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
            {estado.advertencia}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" className="min-h-11" disabled={pendiente}
            onClick={cerrar}>
            {estado.advertencia ? "Cerrar" : "Cancelar"}
          </Button>
          <Button type="submit" variant="outline" className="min-h-11" disabled={pendiente}>
            {pendiente ? "Aprobando…" : "Aprobar solicitud"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
