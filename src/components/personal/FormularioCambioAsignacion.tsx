"use client";

import { useActionState } from "react";
import type { OpcionAltaEmpleado } from "@/application/personal/ConsultarOpcionesAlta";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoCambioAsignacion {
  readonly datos?: { unidad?: string; categoria?: string; vigenteDesde: string; motivo: string };
  readonly error?: string;
}

export function FormularioCambioAsignacion({ accion, opciones, campo }: {
  readonly accion: (estado: EstadoCambioAsignacion, datos: FormData) => Promise<EstadoCambioAsignacion>;
  readonly opciones: readonly OpcionAltaEmpleado[];
  readonly campo: "unidad" | "categoria";
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const nombre = campo === "unidad" ? "unidad" : "categoría";
  return (
    <form action={guardar} aria-labelledby="titulo-cambio-asignacion" className="max-w-xl space-y-4 rounded-lg border bg-surface p-5">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="sr-only">Nueva asignación</legend>
        <div className="space-y-1">
          <Label htmlFor="asignacion-destino">{campo === "unidad" ? "Unidad de destino" : "Categoría de destino"}</Label>
          <select id="asignacion-destino" name={campo} required defaultValue={estado.datos?.[campo] ?? ""}
            className="min-h-12 w-full rounded-sm border border-border-control bg-surface px-3">
            <option value="">Seleccioná una {nombre}</option>
            {opciones.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="unidad-vigencia">Vigente desde</Label>
          <DatePicker id="unidad-vigencia" name="vigenteDesde" required defaultValue={estado.datos?.vigenteDesde}
            className="min-h-12 text-base" aria-describedby="unidad-vigencia-ayuda" />
          <p id="unidad-vigencia-ayuda" className="text-sm text-text-2">La asignación anterior termina el día previo.</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="motivo-cambio-unidad">Motivo (opcional)</Label>
          <Input id="motivo-cambio-unidad" name="motivo" defaultValue={estado.datos?.motivo} className="min-h-12 text-base" />
        </div>
        <Button type="submit" disabled={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : `Guardar cambio de ${nombre}`}
        </Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}
