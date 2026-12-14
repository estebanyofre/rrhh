"use client";

import { useActionState, useEffect, useState } from "react";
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

export function FormularioSolicitud({ empleadoId, saldos, accion, consultarCobertura }: {
  readonly empleadoId: number;
  readonly saldos: readonly SaldoParaPedir[];
  readonly accion: (estado: EstadoSolicitud, form: FormData) => Promise<EstadoSolicitud>;
  /** M3.1 · RN-VAC-15: advertencia de cobertura al elegir fechas (no bloquea). */
  readonly consultarCobertura?: (empleadoId: number, desde: string, hasta: string) => Promise<string | null>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [periodo, setPeriodo] = useState(saldos[0]?.anioPeriodo);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [cobertura, setCobertura] = useState<{ desde: string; hasta: string; texto: string } | null>(null);
  const saldo = saldos.find((s) => s.anioPeriodo === periodo);
  const dias = diasCorridos(desde, hasta);
  const alcanza = saldo !== undefined && dias !== null && dias >= 1 && dias <= saldo.diasPendientes;
  const quedan = saldo && dias !== null && dias >= 1 ? saldo.diasPendientes - dias : null;
  const advertencia = cobertura && cobertura.desde === desde && cobertura.hasta === hasta ? cobertura.texto : null;

  useEffect(() => {
    if (!consultarCobertura || !desde || !hasta || dias === null || dias < 1) return;
    let vigente = true;
    consultarCobertura(empleadoId, desde, hasta)
      .then((texto) => {
        // setState dentro del .then (asincrónico); el render solo lo muestra
        // si sigue correspondiendo a las fechas actuales.
        if (vigente) setCobertura(texto ? { desde, hasta, texto } : null);
      })
      .catch(() => { /* el preview es informativo: nunca interrumpe */ });
    return () => { vigente = false; };
  }, [consultarCobertura, empleadoId, desde, hasta, dias]);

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
      <div className="space-y-1">
        <Label htmlFor="solicitud-excepcion">Excepción documentada (opcional)</Label>
        <Input id="solicitud-excepcion" name="excepcion" type="text" className="min-h-11"
          aria-describedby="solicitud-excepcion-ayuda" />
        <p id="solicitud-excepcion-ayuda" className="text-sm text-text-2">
          Solo si el goce cae fuera del 1 de octubre al 30 de abril o el tramo dura menos de 7 días
          (mutuo acuerdo o convenio). Queda registrado en la solicitud.
        </p>
      </div>
      {dias !== null && dias >= 1 && saldo && (
        <p role="status" className={alcanza ? "text-sm text-text-2" : "text-sm font-medium text-coral-strong"}>
          {dias} {dias === 1 ? "día pedido" : "días pedidos"} · quedan {quedan}
          {!alcanza && " · El saldo no alcanza para esa cantidad de días."}
        </p>
      )}
      {advertencia && (
        <p role="status" className="rounded-lg border border-amber-600/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          {advertencia} La solicitud se puede enviar igual: la advertencia no bloquea.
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
