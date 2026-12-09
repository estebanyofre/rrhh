"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

export type EstadoRevision = { resuelta?: boolean; error?: string };

export function FormularioRevision({ accion }: {
  readonly accion: (estado: EstadoRevision, form: FormData) => Promise<EstadoRevision>;
}) {
  const [estado, enviar, pendiente] = useActionState(accion, {});
  if (estado.resuelta) return <p role="status">Revisión guardada.</p>;
  return (
    <form action={enviar} className="space-y-3 rounded-lg border bg-surface p-5">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="font-semibold">Resolver justificación</legend>
        <label className="block">Motivo (obligatorio solo para rechazar)
          <textarea name="motivo" rows={3} className="block w-full rounded-md border border-border-control p-2" />
        </label>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" name="decision" value="aprobar">Aprobar justificación</Button>
          <Button type="submit" name="decision" value="rechazar" variant="destructive">Rechazar justificación</Button>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}
