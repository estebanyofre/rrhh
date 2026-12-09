"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

export type EstadoJustificacion = { enviada?: boolean; error?: string };

export function FormularioJustificacion({ exigeCertificado, accion }: {
  readonly exigeCertificado: boolean;
  readonly accion: (estado: EstadoJustificacion, form: FormData) => Promise<EstadoJustificacion>;
}) {
  const [estado, enviar, pendiente] = useActionState(accion, {});
  if (estado.enviada) return <p role="status">Justificación enviada. Está pendiente de revisión.</p>;
  return (
    <form action={enviar} className="max-w-xl space-y-4 rounded-lg border bg-surface p-5">
      <fieldset disabled={pendiente} className="space-y-4">
        <legend className="sr-only">Datos de la justificación</legend>
        <label className="block">Motivo
          <textarea name="texto" required rows={4} className="block w-full rounded-md border border-border-control p-2" />
        </label>
        <label className="block">Certificado {exigeCertificado ? "(obligatorio)" : "(opcional)"}
          <input name="certificado" type="file" required={exigeCertificado} aria-describedby="ayuda-certificado"
            accept="application/pdf,image/jpeg,image/png,image/webp" className="block max-w-full" />
        </label>
        <p id="ayuda-certificado" className="text-sm text-text-2">PDF, JPG, PNG o WEBP de hasta 10 MB.</p>
        <Button type="submit">{pendiente ? "Enviando…" : "Enviar justificación"}</Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}
