"use client";

import { useActionState, useId } from "react";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

/** TK-88: solicitud de acceso, rectificación o supresión sin mensajes libres. */
export function FormularioSolicitudTitular({ accion, documentos, ruta }: {
  readonly accion: (estado: EstadoConfirmacion, formData: FormData) => Promise<EstadoConfirmacion>;
  readonly documentos: readonly { readonly id: string; readonly nombre: string }[];
  readonly ruta: string;
}) {
  const [estado, crear, pendiente] = useActionState(accion, {});
  const idTipo = useId();
  const idDocumento = useId();
  return (
    <form action={crear} className="space-y-3 border-t pt-4">
      <h3 className="font-semibold">Solicitar revisión de mis documentos</h3>
      <p className="text-sm text-text-2">
        RRHH revisa y atiende la solicitud. No escribas diagnósticos ni datos clínicos en este formulario.
      </p>
      <input type="hidden" name="ruta" value={ruta} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={idTipo}>Tipo de solicitud</Label>
          <select id={idTipo} name="tipoSolicitud" className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm" defaultValue="ACCESO">
            <option value="ACCESO">Acceso</option>
            <option value="RECTIFICACION">Rectificación</option>
            <option value="SUPRESION">Supresión</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={idDocumento}>Documento (opcional)</Label>
          <select id={idDocumento} name="documento" className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm" defaultValue="">
            <option value="">Solicitud general</option>
            {documentos.map((documento) => (
              <option key={documento.id} value={`LEGAJO:${documento.id}`}>{documento.nombre}</option>
            ))}
          </select>
        </div>
      </div>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {!estado.error && Object.keys(estado).length > 0 && (
        <p role="status" className="text-sm font-medium text-green">Solicitud registrada.</p>
      )}
      <Button type="submit" disabled={pendiente}>{pendiente ? "Registrando…" : "Registrar solicitud"}</Button>
    </form>
  );
}
