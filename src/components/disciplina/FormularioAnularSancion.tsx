"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

export type EstadoAnulacion = { anulada?: boolean; error?: string };

export function FormularioAnularSancion({ accion }: {
  readonly accion: (estado: EstadoAnulacion, form: FormData) => Promise<EstadoAnulacion>;
}) {
  const [estado, anular, pendiente] = useActionState(accion, {});
  if (estado.anulada) return <p role="status">Sanción anulada.</p>;
  return (
    <details open={estado.error ? true : undefined} className="border-t pt-2">
      <summary className="cursor-pointer font-medium">Anular sanción</summary>
      <form action={anular} className="mt-3 space-y-3">
        <fieldset disabled={pendiente} className="space-y-3">
          <legend className="sr-only">Confirmar anulación</legend>
          <label className="block">Motivo de la anulación
            <textarea name="motivo" required rows={3} className="block w-full rounded-md border border-border-control p-2" />
          </label>
          <p className="text-sm text-text-2">La anulación es definitiva.</p>
          <Button type="submit" variant="destructive">{pendiente ? "Anulando…" : "Anular definitivamente"}</Button>
        </fieldset>
        {estado.error && <Alerta>{estado.error}</Alerta>}
      </form>
    </details>
  );
}
