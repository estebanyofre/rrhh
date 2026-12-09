"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface EstadoCargaHoras {
  readonly error?: string;
  readonly guardada?: boolean;
}

export function FormularioCargaHoras({ empleadoId, anio, mes, horasInicial, accion }: {
  readonly empleadoId: number;
  readonly anio: number;
  readonly mes: number;
  readonly horasInicial: number | null;
  readonly accion: (estado: EstadoCargaHoras, form: FormData) => Promise<EstadoCargaHoras>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="empleadoId" value={empleadoId} />
      <input type="hidden" name="anio" value={anio} />
      <input type="hidden" name="mes" value={mes} />
      <div className="space-y-1">
        <label htmlFor={`horas-${empleadoId}`} className="sr-only">Horas de {empleadoId}</label>
        <Input id={`horas-${empleadoId}`} name="horas" type="number" min="0" step="0.25" required
          defaultValue={horasInicial ?? ""} className="min-h-11 w-28" aria-label={`Horas trabajadas del empleado ${empleadoId}`} />
      </div>
      <div className="space-y-1">
        <label htmlFor={`obs-${empleadoId}`} className="sr-only">Observaciones de {empleadoId}</label>
        <Input id={`obs-${empleadoId}`} name="observaciones" type="text" className="min-h-11 w-44"
          aria-label={`Observaciones del empleado ${empleadoId}`} />
      </div>
      <Button type="submit" variant="outline" disabled={pendiente} className="min-h-11">
        {pendiente ? "Guardando…" : "Guardar"}
      </Button>
      {estado.error && <span className="basis-full"><Alerta>{estado.error}</Alerta></span>}
      {estado.guardada && <span role="status" className="basis-full text-sm text-text-2">Horas guardadas.</span>}
    </form>
  );
}
