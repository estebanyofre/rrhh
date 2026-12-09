"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export interface EstadoEscala {
  readonly texto?: string;
  readonly error?: string;
  readonly guardada?: boolean;
}

export function FormularioEscala({ inicial, accion }: {
  readonly inicial: string;
  readonly accion: (estado: EstadoEscala, form: FormData) => Promise<EstadoEscala>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} className="max-w-xl space-y-4 rounded-lg border bg-surface p-5">
      <Label htmlFor="escala">Tramos de antigüedad</Label>
      <p id="ayuda-escala" className="text-sm text-text-2">
        Un tramo por línea: años desde, años hasta, días de vacaciones. Por ejemplo: 0,4,14.
        En el último tramo, dejá vacío el tope: 5,,21.
      </p>
      <textarea id="escala" name="escala" rows={6} required disabled={pendiente}
        defaultValue={estado.texto ?? inicial} aria-describedby="ayuda-escala"
        className="w-full rounded-sm border border-border-control bg-surface px-3 py-2" />
      <Button type="submit" disabled={pendiente} className="min-h-12">{pendiente ? "Guardando…" : "Guardar escala"}</Button>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.guardada && <p role="status">Escala guardada.</p>}
    </form>
  );
}
