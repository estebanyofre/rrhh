"use client";

import { useRouter } from "next/navigation";
import { useEffect, useActionState, useState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Alta de horas adicionales (UC-42, M2.2): empleado, fecha, un solo modo —
 * minutos o tramo (que puede cruzar medianoche) — y motivo. Sin efecto
 * monetario ni estado de aprobación hasta que M2.3/M4 lo definan.
 */

export interface EstadoHorasAdicionales {
  readonly error?: string;
  readonly guardado?: boolean;
  /** Legajo guardado, para navegar al listado de sus cargas (UC-42). */
  readonly guardadoEmpleado?: number;
}

const hhmm = (minuto: number): string =>
  `${String(Math.floor(minuto / 60)).padStart(2, "0")}:${String(minuto % 60).padStart(2, "0")}`;

export function FormularioHorasAdicionales({
  accion,
  empleados,
  empleadoElegido,
}: {
  readonly accion: (estado: EstadoHorasAdicionales, datos: FormData) => Promise<EstadoHorasAdicionales>;
  readonly empleados: readonly { readonly id: string; readonly legajo: string; readonly apellido: string; readonly nombres: string }[];
  readonly empleadoElegido: string;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [modo, setModo] = useState<"MINUTOS" | "TRAMO">("MINUTOS");
  const router = useRouter();
  useEffect(() => {
    if (estado.guardado && estado.guardadoEmpleado) {
      router.replace(`/liquidacion/horas-adicionales?empleado=${estado.guardadoEmpleado}`);
    }
  }, [estado.guardado, estado.guardadoEmpleado, router]);
  return (
    <form action={guardar} aria-labelledby="titulo-carga-horas" className="space-y-4 rounded-lg border bg-surface p-5">
      <h2 id="titulo-carga-horas" className="text-xl font-semibold">Cargar horas adicionales</h2>
      <fieldset disabled={pendiente} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="horas-adicionales-empleado">Empleado</Label>
            <select id="horas-adicionales-empleado" name="empleado" required defaultValue={empleadoElegido}
              className="min-h-12 w-full rounded-sm border border-border-control bg-surface px-3 text-base">
              <option value="">Seleccioná una opción</option>
              {empleados.map((empleado) => (
                <option key={empleado.id} value={empleado.id}>
                  {`${empleado.apellido}, ${empleado.nombres} · Legajo ${empleado.legajo}`}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="horas-adicionales-fecha">Fecha (DD/MM/AAAA)</Label>
            <Input id="horas-adicionales-fecha" name="fecha" type="text" inputMode="numeric" required
              className="min-h-12 text-base" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="horas-adicionales-modo">Modo</Label>
            <select id="horas-adicionales-modo" name="modo" value={modo}
              onChange={(evento) => setModo(evento.target.value === "TRAMO" ? "TRAMO" : "MINUTOS")}
              className="min-h-12 w-full rounded-sm border border-border-control bg-surface px-3 text-base">
              <option value="MINUTOS">Minutos</option>
              <option value="TRAMO">Tramo (desde–hasta)</option>
            </select>
          </div>
        </div>
        {modo === "MINUTOS" ? (
          <div className="space-y-1 max-w-xs">
            <Label htmlFor="horas-adicionales-minutos">Minutos adicionales (1 a 1440)</Label>
            <Input id="horas-adicionales-minutos" name="minutos" type="number" min={1} max={1440} inputMode="numeric"
              className="min-h-12 text-base" />
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="horas-adicionales-desde">Desde (HH:MM)</Label>
              <Input id="horas-adicionales-desde" name="desde" type="time" step={60} className="min-h-12 text-base" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="horas-adicionales-hasta">Hasta (HH:MM; antes de desde cruza medianoche)</Label>
              <Input id="horas-adicionales-hasta" name="hasta" type="time" step={60} className="min-h-12 text-base" />
            </div>
          </div>
        )}
        <div className="space-y-1">
          <Label htmlFor="horas-adicionales-motivo">Motivo</Label>
          <Input id="horas-adicionales-motivo" name="motivo" required className="min-h-12 text-base" />
        </div>
        <Button type="submit" disabled={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : "Guardar carga"}
        </Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <p role="status" className="text-sm text-green">
        {estado.guardado ? "Carga guardada con auditoría; sin efecto en el sueldo hasta que una regla aprobada la use." : ""}
      </p>
    </form>
  );
}

export const formatoHora = hhmm;
