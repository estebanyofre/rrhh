"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoDevolucion {
  readonly error?: string;
  readonly guardado?: boolean;
}

/** Devolución de una línea pendiente (UC-50, RN-EQU-05/06). */
export function FormularioDevolucion({ accion, pendiente, depositos, fechaHoy }: {
  readonly accion: (estado: EstadoDevolucion, datos: FormData) => Promise<EstadoDevolucion>;
  readonly pendiente: number;
  readonly depositos: readonly { id: number; nombre: string }[];
  readonly fechaHoy: string;
}) {
  const [estado, guardar, pendienteGuardado] = useActionState(accion, {});
  return (
    <form action={guardar} className="space-y-3 rounded-md border p-3">
      {estado.error && <Alerta><strong>No se pudo registrar la devolución:</strong> {estado.error}</Alerta>}
      {estado.guardado && <Alerta><strong>Devolución registrada:</strong> El pendiente se actualizó.</Alerta>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label>Fecha</Label>
          <DatePicker name="fecha" required defaultValue={fechaHoy} className="min-h-11" aria-label="Fecha de devolución" />
        </div>
        <div className="space-y-1">
          <Label>Cantidad</Label>
          <Input name="cantidad" type="number" min={1} max={pendiente} required defaultValue={1} className="min-h-11" aria-label="Cantidad devuelta" />
        </div>
        <div className="space-y-1">
          <Label>Estado</Label>
          <select name="estado" required defaultValue="APTA" className="min-h-11 w-full rounded-md border bg-surface px-3" aria-label="Estado de lo devuelto">
            <option value="APTA">Apta</option>
            <option value="DANADA">Dañada</option>
            <option value="PERDIDA_ROBO">Pérdida o robo</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label>Depósito de recepción</Label>
          <select name="depositoId" className="min-h-11 w-full rounded-md border bg-surface px-3" aria-label="Depósito de recepción">
            <option value="">Sin depósito</option>
            {depositos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label>Motivo</Label>
          <Input name="motivo" className="min-h-11" aria-label="Motivo de la devolución" />
        </div>
      </div>
      <Button type="submit" disabled={pendienteGuardado}>{pendienteGuardado ? "Guardando…" : "Registrar devolución"}</Button>
    </form>
  );
}
