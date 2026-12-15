"use client";

import { useActionState, useId } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoIncidenciaPresentismo {
  readonly error?: string;
  readonly guardada?: boolean;
  readonly errores?: { readonly [campo: string]: string };
}

export type AccionIncidenciaPresentismo = (
  estado: EstadoIncidenciaPresentismo, form: FormData,
) => Promise<EstadoIncidenciaPresentismo>;

/**
 * TK-67: carga normal de una tardanza o salida anticipada para el empleado
 * elegido en Horas trabajadas. Solo la incidencia CONFIRMADA cuenta en el
 * prorrateo por horas del presentismo; la pendiente no resta sola.
 */
export function FormularioIncidenciaPresentismo({ empleadoId, accion }: {
  readonly empleadoId: number;
  readonly accion: AccionIncidenciaPresentismo;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const errores = estado.errores ?? {};
  const id = useId();
  const campo = (nombre: string) => `${id}-${nombre}`;
  return (
    <form action={guardar} className="space-y-4 rounded-lg border border-border bg-surface p-5">
      <input type="hidden" name="empleadoId" value={empleadoId} />
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Incidencia de presentismo</h2>
        <p className="text-sm text-text-2">
          Tardanza o salida anticipada del empleado elegido. La confirmada cuenta en el
          prorrateo por horas del presentismo; la pendiente no resta sola.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor={campo("fecha")}>Fecha</Label>
          <DatePicker id={campo("fecha")} name="fecha" required
            aria-invalid={Boolean(errores.fecha)} className="min-h-11" />
          {errores.fecha && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.fecha}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor={campo("tipo")}>Tipo</Label>
          <select id={campo("tipo")} name="tipo" required defaultValue="TARDANZA"
            aria-invalid={Boolean(errores.tipo)}
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="TARDANZA">Tardanza</option>
            <option value="SALIDA_ANTICIPADA">Salida anticipada</option>
          </select>
          {errores.tipo && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.tipo}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor={campo("minutos")}>Minutos</Label>
          <Input id={campo("minutos")} name="minutos" type="number" min="1" max="1440" step="1" required
            inputMode="numeric" placeholder="45"
            aria-invalid={Boolean(errores.minutos)} className="min-h-11" />
          {errores.minutos && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.minutos}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor={campo("estado")}>Estado</Label>
          <select id={campo("estado")} name="estado" required defaultValue="CONFIRMADA"
            aria-invalid={Boolean(errores.estado)}
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="CONFIRMADA">Confirmada</option>
            <option value="PENDIENTE">Pendiente de revisión</option>
          </select>
          {errores.estado && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.estado}</p>}
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor={campo("motivo")}>Motivo (opcional)</Label>
        <Input id={campo("motivo")} name="motivo" type="text" className="min-h-11" />
      </div>
      <Button type="submit" disabled={pendiente} className="min-h-11">
        {pendiente ? "Registrando…" : "Registrar incidencia"}
      </Button>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.guardada && (
        <p role="status" className="text-sm text-text-2">
          La incidencia quedó registrada con auditoría.
        </p>
      )}
    </form>
  );
}
