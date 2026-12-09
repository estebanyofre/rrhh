"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoBajaEmpleado {
  readonly fechaEgreso?: string;
  readonly motivo?: string;
  readonly error?: string;
}

export function FormularioBajaEmpleado({ accion }: {
  readonly accion: (estado: EstadoBajaEmpleado, datos: FormData) => Promise<EstadoBajaEmpleado>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} aria-labelledby="titulo-baja" className="max-w-xl space-y-4 rounded-lg border bg-surface p-5">
      <h2 id="titulo-baja" className="text-xl font-semibold">Registrar baja</h2>
      <p id="ayuda-baja" className="text-sm text-text-2">Las asignaciones vigentes terminan en la fecha de egreso. El legajo conserva su historial.</p>
      <fieldset disabled={pendiente} className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="fecha-egreso">Fecha de egreso</Label>
          <Input id="fecha-egreso" name="fechaEgreso" type="date" required defaultValue={estado.fechaEgreso} aria-describedby="ayuda-baja" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="motivo-egreso">Motivo de la baja</Label>
          <Input id="motivo-egreso" name="motivo" required defaultValue={estado.motivo} />
        </div>
        <Button type="submit" variant="destructive" className="min-h-12">
          {pendiente ? "Registrando…" : "Registrar baja"}
        </Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}
