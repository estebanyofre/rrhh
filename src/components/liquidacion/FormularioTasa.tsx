"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MonthPicker } from "@/components/ui/MonthPicker";
import { Label } from "@/components/ui/label";

export interface EstadoTasa {
  readonly error?: string;
  readonly guardada?: boolean;
  readonly retroactiva?: boolean;
}

export function FormularioTasa({ conceptoId, accion }: {
  readonly conceptoId: number;
  readonly accion: (estado: EstadoTasa, form: FormData) => Promise<EstadoTasa>;
}) {
  const [estado, cargar, pendiente] = useActionState(accion, {});
  return (
    <form action={cargar} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="conceptoId" value={conceptoId} />
      <div className="space-y-1">
        <Label htmlFor={`tasa-${conceptoId}`}>Tasa (%)</Label>
        <Input id={`tasa-${conceptoId}`} name="tasa" type="text" inputMode="decimal" required className="min-h-11 w-28" />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`vigencia-${conceptoId}`}>Vigente desde</Label>
        <MonthPicker id={`vigencia-${conceptoId}`} name="vigencia" required className="min-h-11" />
      </div>
      <Button type="submit" variant="outline" disabled={pendiente} className="min-h-11">
        {pendiente ? "Cargando…" : "Cargar tasa"}
      </Button>
      {estado.error && <span className="basis-full"><Alerta>{estado.error}</Alerta></span>}
      {estado.guardada && <span role="status" className="basis-full text-sm text-text-2">Tasa cargada.
        {estado.retroactiva && " La vigencia es retroactiva; las planillas pagadas no cambian."}</span>}
    </form>
  );
}
