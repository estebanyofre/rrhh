"use client";

import { useActionState, useState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoSolicitud {
  readonly error?: string;
  readonly guardada?: boolean;
}

export interface SaldoParaPedir {
  readonly anioPeriodo: number;
  readonly diasPendientes: number;
}

function diasCorridos(desde: string, hasta: string): number | null {
  if (!desde || !hasta) return null;
  const inicio = Date.parse(`${desde}T00:00:00Z`);
  const fin = Date.parse(`${hasta}T00:00:00Z`);
  if (Number.isNaN(inicio) || Number.isNaN(fin)) return null;
  return Math.floor((fin - inicio) / 86_400_000) + 1;
}

export function FormularioSolicitud({ empleadoId, saldos, accion }: {
  readonly empleadoId: number;
  readonly saldos: readonly SaldoParaPedir[];
  readonly accion: (estado: EstadoSolicitud, form: FormData) => Promise<EstadoSolicitud>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [periodo, setPeriodo] = useState(saldos[0]?.anioPeriodo);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const saldo = saldos.find((s) => s.anioPeriodo === periodo);
  const dias = diasCorridos(desde, hasta);
  const alcanza = saldo !== undefined && dias !== null && dias >= 1 && dias <= saldo.diasPendientes;
  const quedan = saldo && dias !== null && dias >= 1 ? saldo.diasPendientes - dias : null;

  if (saldos.length === 0) {
    return (
      <p className="rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
        Todavía no hay un período de vacaciones disponible para pedir.
      </p>
    );
  }

  return (
    <form action={guardar} className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <input type="hidden" name="empleadoId" value={empleadoId} />
      <div className="space-y-1">
        <Label htmlFor="solicitud-periodo">Período</Label>
        <select id="solicitud-periodo" name="anioPeriodo" required value={periodo}
          onChange={(evento) => setPeriodo(Number(evento.target.value))}
          className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
          {saldos.map(({ anioPeriodo, diasPendientes }) => (
            <option key={anioPeriodo} value={anioPeriodo}>{anioPeriodo} · quedan {diasPendientes} días</option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="solicitud-desde">Desde</Label>
          <Input id="solicitud-desde" name="desde" type="date" required value={desde}
            onChange={(evento) => setDesde(evento.target.value)} className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="solicitud-hasta">Hasta</Label>
          <Input id="solicitud-hasta" name="hasta" type="date" required value={hasta}
            onChange={(evento) => setHasta(evento.target.value)} className="min-h-11" />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="solicitud-comentario">Comentario (opcional)</Label>
        <Input id="solicitud-comentario" name="comentario" type="text" className="min-h-11" />
      </div>
      {dias !== null && dias >= 1 && saldo && (
        <p role="status" className={alcanza ? "text-sm text-text-2" : "text-sm font-medium text-coral-strong"}>
          {dias} {dias === 1 ? "día pedido" : "días pedidos"} · quedan {quedan}
          {!alcanza && " · El saldo no alcanza para esa cantidad de días."}
        </p>
      )}
      {dias !== null && dias < 1 && (
        <p role="alert" className="text-sm font-medium text-coral-strong">
          La fecha de fin tiene que ser el mismo día o posterior a la de inicio.
        </p>
      )}
      <Button type="submit" disabled={pendiente || !alcanza} className="min-h-12">
        {pendiente ? "Enviando…" : "Solicitar vacaciones"}
      </Button>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.guardada && <p role="status" className="text-sm text-text-2">Solicitud enviada.</p>}
    </form>
  );
}
