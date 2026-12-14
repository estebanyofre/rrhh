"use client";

import { CircleCheck } from "lucide-react";
import type { LicenciaRevisionVista } from "@/application/licencias/ResolverLicencias";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const fecha = (valor: string) => valor.split("-").reverse().join("/");

const ETIQUETAS: Record<string, string> = {
  SOLICITADA: "Solicitada",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
};

interface Props {
  readonly licencias: readonly LicenciaRevisionVista[];
  readonly modo: "revision" | "propias";
  readonly aprobar?: (objetivo: string, estado: EstadoConfirmacion, form: FormData) => Promise<EstadoConfirmacion>;
  readonly rechazar?: (objetivo: string, estado: EstadoConfirmacion, form: FormData) => Promise<EstadoConfirmacion>;
  readonly cancelar?: (objetivo: string, estado: EstadoConfirmacion, form: FormData) => Promise<EstadoConfirmacion>;
  readonly cancelables?: readonly number[];
}

/** UC-86/87: lista de licencias; en revisión el jefe no ve el motivo (RN-LIC-04, ya filtrado en la base). */
export function ListaLicencias({ licencias, modo, aprobar, rechazar, cancelar, cancelables }: Props) {
  if (licencias.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <h2 className="text-[15px] font-semibold text-text">Nada para mostrar acá</h2>
        <p className="mt-1 text-sm text-text-2">
          {modo === "revision" ? "No hay licencias en esta pestaña para tu alcance." : "Todavía no pediste ninguna licencia."}
        </p>
      </div>
    );
  }

  const puedeCancelar = (id: number) => (cancelables ?? []).includes(id);

  return (
    <ul aria-label="Licencias" className="divide-y rounded-lg border border-border bg-surface shadow-card">
      {licencias.map((licencia) => (
        <li key={licencia.id} className="space-y-2 p-4">
          <p className="font-semibold text-text">
            {modo === "revision" ? `${licencia.apellido}, ${licencia.nombres} · ${licencia.legajo}` : licencia.tipoNombre}
            {modo === "revision" && licencia.unidad ? <span className="font-normal text-text-2"> · {licencia.unidad}</span> : null}
          </p>
          <p className="text-sm text-text-2">
            {licencia.tipoNombre} · {fecha(licencia.desde)} al {fecha(licencia.hasta)} · {licencia.dias} días · {ETIQUETAS[licencia.estado] ?? licencia.estado}
          </p>
          {licencia.certificadoPresentado && (
            <p className="text-sm text-text-2">Certificado médico presentado</p>
          )}
          {licencia.motivo && <p className="text-sm text-text-2">{licencia.motivo}</p>}
          {licencia.motivoRechazo && <p className="text-sm text-text-2">Motivo del rechazo: {licencia.motivoRechazo}</p>}
          <AccionesFila>
            {modo === "revision" && licencia.estado === "SOLICITADA" && aprobar && (
              <BotonConfirmacion
                accion={aprobar.bind(null, String(licencia.id))}
                etiqueta="Aprobar"
                titulo={`Aprobar la licencia de ${licencia.apellido}, ${licencia.nombres}`}
                descripcion={`${licencia.tipoNombre} del ${fecha(licencia.desde)} al ${fecha(licencia.hasta)}. No genera falta ni descuento.`}
                etiquetaConfirmar="Aprobar licencia"
                icono="activar"
              />
            )}
            {modo === "revision" && licencia.estado === "SOLICITADA" && rechazar && (
              <BotonConfirmacion
                accion={rechazar.bind(null, String(licencia.id))}
                etiqueta="Rechazar"
                titulo={`Rechazar la licencia de ${licencia.apellido}, ${licencia.nombres}`}
                descripcion="La solicitud queda rechazada y el empleado ve el motivo."
                etiquetaConfirmar="Rechazar solicitud"
                icono="anular"
              >
                <div className="space-y-1">
                  <Label htmlFor={`motivo-rechazo-licencia-${licencia.id}`}>Motivo del rechazo</Label>
                  <Input id={`motivo-rechazo-licencia-${licencia.id}`} name="motivo" type="text" aria-required="true" className="min-h-11" />
                </div>
              </BotonConfirmacion>
            )}
            {puedeCancelar(licencia.id) && cancelar && (
              <BotonConfirmacion
                accion={cancelar.bind(null, String(licencia.id))}
                etiqueta="Cancelar"
                titulo="Cancelar esta licencia"
                descripcion="La solicitud queda cancelada y deja de ocupar el período."
                etiquetaConfirmar="Cancelar licencia"
                icono="anular"
              />
            )}
            {modo === "revision" && licencia.estado === "SOLICITADA" && (
              <span className="inline-flex items-center gap-1 text-xs text-text-3">
                <CircleCheck size={14} aria-hidden="true" /> Revisión humana
              </span>
            )}
          </AccionesFila>
        </li>
      ))}
    </ul>
  );
}
