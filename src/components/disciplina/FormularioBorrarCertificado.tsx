"use client";

import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";

export type EstadoBorradoCertificado = { borrado?: boolean; error?: string };

export function FormularioBorrarCertificado({ accion, documento, nombre, borradoPendiente }: {
  readonly accion: (estado: EstadoBorradoCertificado, datos: FormData) => Promise<EstadoBorradoCertificado>;
  readonly documento: string;
  readonly nombre: string;
  readonly borradoPendiente?: boolean;
}) {
  return (
    <BotonConfirmacion
      accion={accion}
      etiqueta={borradoPendiente ? "Reintentar borrado" : "Borrar"}
      titulo={borradoPendiente ? `Reintentar el borrado de ${nombre}` : `Borrar el certificado ${nombre}`}
      descripcion={borradoPendiente
        ? `El borrado del certificado ${nombre} ya quedó iniciado y no está disponible para ver ni descargar. Se reintentará completar la eliminación.`
        : `Se borrará el certificado ${nombre} y sus copias en el servidor. Esta acción no se puede deshacer.`}
      etiquetaConfirmar={borradoPendiente ? "Reintentar borrado" : "Borrar definitivamente"}
    >
      {borradoPendiente ? (
        <p className="text-sm text-text-2">
          El borrado ya quedó registrado con el motivo original. No hace falta ingresar uno nuevo.
        </p>
      ) : (
        <div className="space-y-1">
          <label htmlFor={`motivo-certificado-${documento}`} className="text-sm font-medium text-text">
            Motivo del borrado
          </label>
          <textarea
            id={`motivo-certificado-${documento}`}
            name="motivo"
            required
            maxLength={500}
            rows={3}
            aria-describedby={`ayuda-motivo-certificado-${documento}`}
            className="block w-full rounded-sm border border-border-control bg-surface p-2 text-sm"
          />
          <p id={`ayuda-motivo-certificado-${documento}`} className="text-sm text-text-2">
            Requerido, hasta 500 caracteres. No incluyas datos sensibles.
          </p>
        </div>
      )}
    </BotonConfirmacion>
  );
}
