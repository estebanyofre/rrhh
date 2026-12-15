"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoValidacionServicio {
  readonly error?: string;
  readonly guardada?: boolean;
}

/** TK-75 · UC-92 (RN-MIX-01): RRHH registra la validación con fuente del estudio. */
export function FormularioValidacionServicio({ accion }: {
  readonly accion: (estado: EstadoValidacionServicio, form: FormData) => Promise<EstadoValidacionServicio>;
}) {
  const [estado, enviar, pendiente] = useActionState(accion, {} as EstadoValidacionServicio);
  return (
    <form action={enviar} className="space-y-4 rounded-lg border border-border bg-surface p-4 shadow-card">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="val-fuente">Fuente de la validación</Label>
          <Input id="val-fuente" name="fuente" type="text" required className="min-h-11"
            placeholder="P. ej. Dictamen del estudio contable 2026-01" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="val-por">Validado por (estudio o responsable)</Label>
          <Input id="val-por" name="validadoPor" type="text" className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="val-desde">Vigente desde</Label>
          <DatePicker id="val-desde" name="vigenteDesde" required className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="val-motivo">Motivo (opcional)</Label>
          <Input id="val-motivo" name="motivo" type="text" className="min-h-11" />
        </div>
      </div>
      <p className="text-sm text-text-2">
        Con esta validación vigente, las líneas nuevas con parte monotributista se pueden generar y los
        pagos del circuito separado quedan habilitados para este legajo.
      </p>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.guardada && (
        <p role="status" className="rounded-lg border border-emerald-600/40 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200">
          Validación registrada.
        </p>
      )}
      <Button type="submit" className="min-h-11" disabled={pendiente}>
        {pendiente ? "Guardando…" : "Registrar validación"}
      </Button>
    </form>
  );
}
