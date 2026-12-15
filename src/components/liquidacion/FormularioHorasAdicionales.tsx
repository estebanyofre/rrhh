"use client";

import { useActionState, useEffect, useState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

/**
 * Alta de horas adicionales (UC-42, M2.2): empleado, fecha, un solo modo —
 * minutos o tramo (que puede cruzar medianoche) — y motivo. Sin efecto
 * monetario ni estado de aprobación hasta que M2.3/M4 lo definan.
 * El listado se consulta por acción de servidor, sin depender del parámetro
 * de búsqueda de la URL (que se perdía tras un error del formulario).
 */

export interface EstadoHorasAdicionales {
  readonly error?: string;
  readonly guardado?: boolean;
  readonly empleado?: number;
}

export type CargasHorasAdicionalesVista = {
  readonly legajo: string;
  readonly nombreCompleto: string;
  readonly cargas: readonly {
    readonly fecha: string;
    readonly modo: "MINUTOS" | "TRAMO";
    readonly minutos: number | null;
    readonly tramo: { readonly desde: number; readonly hasta: number } | null;
    readonly motivo: string;
  }[];
};

const hhmm = (minuto: number): string =>
  `${String(Math.floor(minuto / 60)).padStart(2, "0")}:${String(minuto % 60).padStart(2, "0")}`;

export function FormularioHorasAdicionales({
  accion,
  consultar,
  empleados,
}: {
  readonly accion: (estado: EstadoHorasAdicionales, datos: FormData) => Promise<EstadoHorasAdicionales>;
  readonly consultar: (empleado: number) => Promise<CargasHorasAdicionalesVista | null>;
  readonly empleados: readonly { readonly id: string; readonly legajo: string; readonly apellido: string; readonly nombres: string }[];
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [modo, setModo] = useState<"MINUTOS" | "TRAMO">("MINUTOS");
  const [empleado, setEmpleado] = useState<string>("");
  const [cargas, setCargas] = useState<CargasHorasAdicionalesVista | null>(null);

  const consultarCargas = (legajoElegido: string) => {
    if (!legajoElegido) { setCargas(null); return; }
    consultar(Number(legajoElegido))
      .then((vista) => setCargas(vista))
      .catch(() => setCargas(null));
  };

  // Al guardar, el listado local quedó desactualizado: se reconsulta el legajo
  // del estado. La dependencia es el objeto de estado completo para que un
  // segundo guardado del mismo legajo también refresque (guardado/empleado
  // no cambian entre guardados consecutivos).
  useEffect(() => {
    if (!estado.guardado || !estado.empleado) return;
    let vivo = true;
    consultar(estado.empleado)
      .then((vista) => { if (vivo) setCargas(vista); })
      .catch(() => { if (vivo) setCargas(null); });
    return () => { vivo = false; };
  }, [estado, consultar]);
  return (
    <form action={guardar} aria-labelledby="titulo-carga-horas" className="space-y-4 rounded-lg border bg-surface p-5">
      <h2 id="titulo-carga-horas" className="text-xl font-semibold">Cargar horas adicionales</h2>
      <fieldset disabled={pendiente} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="horas-adicionales-empleado">Empleado</Label>
            <select id="horas-adicionales-empleado" name="empleado" required value={empleado}
              onChange={(evento) => { setEmpleado(evento.target.value); consultarCargas(evento.target.value); }}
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
            <Label htmlFor="horas-adicionales-fecha">Fecha</Label>
            <DatePicker id="horas-adicionales-fecha" name="fecha" required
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
        <Button type="submit" disabled={pendiente || !empleado} className="min-h-12">
          {pendiente ? "Guardando…" : "Guardar carga"}
        </Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <p role="status" className="text-sm text-green">
        {estado.guardado ? "Carga guardada con auditoría; sin efecto en el sueldo hasta que una regla aprobada la use." : ""}
      </p>
      {cargas && (
        <section aria-label="Cargas del legajo" className="space-y-2 border-t pt-4">
          <p className="text-sm text-text-2">
            {`Cargas de ${cargas.nombreCompleto} · Legajo ${cargas.legajo}`}
          </p>
          {cargas.cargas.length === 0 ? <p className="text-sm">No hay horas adicionales cargadas.</p> : (
            <ul className="space-y-1 text-sm">
              {cargas.cargas.map((carga) => (
                <li key={carga.fecha + carga.motivo}>
                  {carga.fecha.split("-").reverse().join("/")} · {carga.modo === "MINUTOS"
                    ? `${carga.minutos} minutos`
                    : `${hhmm(carga.tramo!.desde)}–${hhmm(carga.tramo!.hasta)}`} · {carga.motivo}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </form>
  );
}
