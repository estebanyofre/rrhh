"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function FormularioDocumentoLegajo({ accion }: {
  readonly accion: (estado: string, datos: FormData) => Promise<string>;
}) {
  const [error, adjuntar, pendiente] = useActionState(accion, "");
  return (
    <form action={adjuntar} className="space-y-3">
      <Label htmlFor="archivo-legajo">Archivo del legajo</Label>
      <p id="ayuda-archivo" className="text-sm text-text-2">PDF, JPG, PNG o WEBP. Hasta 10 MB.</p>
      <input id="archivo-legajo" name="archivo" type="file" required aria-describedby="ayuda-archivo"
        accept="application/pdf,image/jpeg,image/png,image/webp" className="block max-w-full" />
      <Button disabled={pendiente}>{pendiente ? "Adjuntando…" : "Adjuntar documento"}</Button>
      {error && <Alerta>{error}</Alerta>}
    </form>
  );
}

export type EstadoBorradoDocumento = { borrado?: boolean; error?: string };

export function FormularioBorrarDocumentoLegajo({ accion, documento, nombre, borradoPendiente }: {
  readonly accion: (estado: EstadoBorradoDocumento, datos: FormData) => Promise<EstadoBorradoDocumento>;
  readonly documento: string;
  readonly nombre: string;
  readonly borradoPendiente?: boolean;
}) {
  return (
    <BotonConfirmacion
      accion={accion}
      etiqueta={borradoPendiente ? "Reintentar borrado" : "Borrar"}
      titulo={borradoPendiente ? `Reintentar el borrado de ${nombre}` : `Borrar ${nombre}`}
      descripcion={borradoPendiente
        ? `El borrado de ${nombre} ya quedó iniciado y el documento no está disponible para descargar. Se reintentará completar la eliminación.`
        : `Se borrará ${nombre} y sus copias en el servidor. Esta acción no se puede deshacer.`}
      etiquetaConfirmar={borradoPendiente ? "Reintentar borrado" : "Borrar definitivamente"}
    >
      {borradoPendiente ? (
        <p className="text-sm text-text-2">
          El borrado ya quedó registrado con el motivo original. No hace falta ingresar uno nuevo.
        </p>
      ) : (
        <div className="space-y-1">
          <label htmlFor={`motivo-documento-${documento}`} className="text-sm font-medium text-text">
            Motivo del borrado
          </label>
          <textarea
            id={`motivo-documento-${documento}`}
            name="motivo"
            required
            maxLength={500}
            rows={3}
            aria-describedby={`ayuda-motivo-documento-${documento}`}
            className="block w-full rounded-sm border border-border-control bg-surface p-2 text-sm"
          />
          <p id={`ayuda-motivo-documento-${documento}`} className="text-sm text-text-2">
            Requerido, hasta 500 caracteres. No incluyas datos sensibles.
          </p>
        </div>
      )}
    </BotonConfirmacion>
  );
}

export function FormularioClasificacionDocumento({ accion, estado, etiqueta }: {
  readonly accion: (estado: string, datos: FormData) => Promise<string>;
  readonly estado: "PENDIENTE" | "SENSIBLE" | "NO_SENSIBLE";
  readonly etiqueta: string;
}) {
  const [error, clasificar, pendiente] = useActionState(accion, "");
  return (
    <form action={clasificar} aria-labelledby={etiqueta} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {estado !== "SENSIBLE" &&
          <Button type="submit" variant="outline" name="sensible" value="si" disabled={pendiente}>Marcar como sensible</Button>}
        {estado !== "NO_SENSIBLE" &&
          <Button type="submit" variant="outline" name="sensible" value="no" disabled={pendiente}>Marcar como no sensible</Button>}
      </div>
      {pendiente && <p role="status">Guardando clasificación…</p>}
      {error && <Alerta>{error}</Alerta>}
    </form>
  );
}
