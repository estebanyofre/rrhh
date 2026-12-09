"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

export function FormularioBorrarFalta({ accion }: {
  readonly accion: (estado: { error?: string }, form: FormData) => Promise<{ error?: string }>;
}) {
  const [estado, borrar, pendiente] = useActionState(accion, {});
  return (
    <details open={estado.error ? true : undefined} className="rounded-lg border bg-surface p-5">
      <summary className="cursor-pointer font-semibold">Borrar esta falta</summary>
      <form action={borrar} className="mt-3 space-y-3">
        <fieldset disabled={pendiente} className="space-y-3">
          <legend className="sr-only">Confirmar el borrado de la falta</legend>
          <label className="block">
            <input type="checkbox" name="confirmar" value="si" required /> Confirmo que quiero borrar la falta y sus certificados.
          </label>
          <Button type="submit" variant="destructive">{pendiente ? "Borrando…" : "Borrar definitivamente"}</Button>
        </fieldset>
        {estado.error && <Alerta>{estado.error}</Alerta>}
      </form>
    </details>
  );
}
