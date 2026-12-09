"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

export interface EstadoSaldos {
  readonly error?: string;
  readonly calculado?: boolean;
}

export function FormularioSaldos({ periodo, accion }: {
  readonly periodo: number;
  readonly accion: (estado: EstadoSaldos, form: FormData) => Promise<EstadoSaldos>;
}) {
  const [estado, calcular, pendiente] = useActionState(accion, {});
  return (
    <form action={calcular} className="space-y-3 rounded-lg border border-border bg-surface p-5 shadow-card">
      <input type="hidden" name="periodo" value={periodo} />
      <p className="text-sm text-text-2">
        Calcula o actualiza el saldo de {periodo} para todos los empleados que trabajaron en el período.
        Los saldos con solicitudes aprobadas no se modifican.
      </p>
      <Button type="submit" disabled={pendiente} className="min-h-11">
        {pendiente ? "Calculando…" : "Calcular saldos del período"}
      </Button>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.calculado && <p role="status" className="text-sm text-text-2">Saldos calculados para {periodo}.</p>}
    </form>
  );
}
