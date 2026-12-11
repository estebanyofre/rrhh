"use client";

import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function FormularioEstadoPlanilla({ accion, operacion, periodoId, bloqueadas = 0, pendientes = 0 }: {
  accion: (estado: string, form: FormData) => Promise<string>;
  operacion: "ENVIAR" | "DEVOLVER";
  periodoId: number;
  bloqueadas?: number;
  /** M4.2 · RN-LIQ-41: las propuestas pendientes bloquean el envío. */
  pendientes?: number;
}) {
  const [error, enviar, pendiente] = useActionState(accion, "");
  const id = useId();
  return (
    <form action={enviar} aria-label={operacion === "ENVIAR" ? "Enviar a Finanzas" : "Devolver planilla"}
      className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="periodoId" value={periodoId} />
      <input type="hidden" name="accion" value={operacion} />
      {operacion === "DEVOLVER" && <div className="space-y-1">
        <Label htmlFor={id}>Motivo de devolución (obligatorio)</Label>
        <textarea id={id} name="motivo" rows={2} required className="block w-full rounded border border-border-control bg-surface p-2"
          aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
      </div>}
      <Button type="submit" disabled={pendiente || bloqueadas > 0 || pendientes > 0}>
        {pendiente ? "Guardando…" : operacion === "DEVOLVER" ? "Devolver a borrador" :
          bloqueadas ? `Enviar a Finanzas (${bloqueadas} bloqueadas)` :
          pendientes ? `Enviar a Finanzas (${pendientes} por decidir)` : "Enviar a Finanzas"}
      </Button>
      {error && <p id={`${id}-error`} role="alert" className="basis-full text-sm text-destructive">{error}</p>}
    </form>
  );
}
