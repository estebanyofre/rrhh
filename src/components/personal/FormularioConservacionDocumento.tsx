"use client";

import { useId } from "react";
import { BotonConfirmacion, type EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { Label } from "@/components/ui/label";

/** TK-88: bloquear o levantar la conservación de un adjunto, siempre con motivo. */
export function FormularioConservacionDocumento({ accion, bloquear, camposOcultos, nombre }: {
  readonly accion: (estado: EstadoConfirmacion, formData: FormData) => Promise<EstadoConfirmacion>;
  readonly bloquear: boolean;
  readonly camposOcultos: Readonly<Record<string, string>>;
  readonly nombre: string;
}) {
  const idMotivo = useId();
  return (
    <BotonConfirmacion
      accion={accion}
      etiqueta={bloquear ? "Bloquear conservación" : "Levantar bloqueo"}
      titulo={bloquear ? `Bloquear ${nombre}` : `Levantar bloqueo de ${nombre}`}
      descripcion={bloquear
        ? "El documento no podrá eliminarse desde la aplicación hasta que levantes el bloqueo. Queda auditado con el motivo."
        : "El documento vuelve a poder eliminarse manualmente. Queda auditado con el motivo."}
      etiquetaConfirmar={bloquear ? "Sí, bloquear" : "Sí, levantar"}
      camposOcultos={camposOcultos}
      variant="outline"
      icono={bloquear ? "anular" : "activar"}
    >
      <div className="space-y-1.5">
        <Label htmlFor={idMotivo}>Motivo <span aria-hidden="true">*</span></Label>
        <textarea
          id={idMotivo}
          name="motivo"
          required
          maxLength={500}
          rows={3}
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          aria-describedby={`${idMotivo}-ayuda`}
        />
        <p id={`${idMotivo}-ayuda`} className="text-[13px] text-text-3">
          Requerido, hasta 500 caracteres. No incluyas diagnósticos ni datos clínicos.
        </p>
      </div>
    </BotonConfirmacion>
  );
}
