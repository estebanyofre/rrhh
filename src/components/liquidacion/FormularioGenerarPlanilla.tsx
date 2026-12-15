"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MonthPicker } from "@/components/ui/MonthPicker";

export function FormularioGenerarPlanilla({ accion, periodoId, generado }: {
  accion: (estado: string, form: FormData) => Promise<string>;
  periodoId?: number;
  generado?: boolean;
}) {
  const [error, enviar, pendiente] = useActionState(accion, "");
  return (
    <form action={enviar} className="flex flex-wrap items-end gap-3">
      {periodoId ? <input type="hidden" name="periodoId" value={periodoId} /> : (
        <div className="space-y-1">
          <Label htmlFor="mes-planilla">Período</Label>
          <MonthPicker id="mes-planilla" name="mes" min="1900-01" max="9999-12" required
            className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm" />
        </div>
      )}
      <Button type="submit" disabled={pendiente} className="min-h-11">
        {pendiente ? "Calculando…" : generado ? "Recalcular" : "Generar período"}
      </Button>
      {error && <p role="alert" className="basis-full text-sm text-destructive">{error}</p>}
    </form>
  );
}
