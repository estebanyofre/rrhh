"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoBajaEmpleado {
  readonly fechaEgreso?: string;
  readonly motivo?: string;
  readonly error?: string;
}

export function FormularioBajaEmpleado({ accion, cancelarHref = "/personal/empleados" }: {
  readonly accion: (estado: EstadoBajaEmpleado, datos: FormData) => Promise<EstadoBajaEmpleado>;
  readonly cancelarHref?: string;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} aria-label="Registrar baja"
      className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <p id="ayuda-baja" className="text-sm text-text-2">
        Las asignaciones vigentes terminan en la fecha de egreso. El legajo conserva su historial.
      </p>
      <fieldset disabled={pendiente} className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="fecha-egreso">Fecha de egreso</Label>
          <DatePicker id="fecha-egreso" name="fechaEgreso" required defaultValue={estado.fechaEgreso}
            aria-describedby="ayuda-baja" className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="motivo-egreso">Motivo de la baja</Label>
          <Input id="motivo-egreso" name="motivo" required defaultValue={estado.motivo} className="min-h-12 text-base" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="destructive" className="min-h-12">
            {pendiente ? "Guardando…" : "Guardar"}
          </Button>
          <Link href={cancelarHref} className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Cancelar
          </Link>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}
