"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { DiaCalendarioVista } from "@/application/liquidacion/CalendarioFeriados";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EmpleadoParaConfirmacion } from "./CalendarioFeriados";

/**
 * TK-103 · UC-76 (confirmación masiva): por día del calendario, confirma la
 * jornada programada de una lista de empleados —sin la excepción del día— con
 * motivo obligatorio, en una sola transacción. Quien no tiene jornada ese día
 * o ya confirmó se informa como salteado, salvo que se pida reemplazar.
 */
export interface EstadoConfirmacionMasiva {
  readonly error?: string;
  readonly resultado?: {
    readonly confirmadas: readonly number[];
    readonly sinJornada: readonly number[];
    readonly yaConfirmadas: readonly number[];
  };
}

const textoFecha = (iso: string) => iso.split("-").reverse().join("/");
const claseSelect =
  "min-h-12 w-full rounded-sm border border-border-control bg-surface px-3 text-base";

export function ConfirmacionMasivaFeriados({ dias, empleados, accionMasiva }: {
  readonly dias: readonly DiaCalendarioVista[];
  readonly empleados: readonly EmpleadoParaConfirmacion[];
  readonly accionMasiva: (
    estado: EstadoConfirmacionMasiva,
    datos: FormData,
  ) => Promise<EstadoConfirmacionMasiva>;
}) {
  const [estado, enviar, pendiente] = useActionState(accionMasiva, {});
  const [calendarioId, setCalendarioId] = useState("");
  const [seleccionados, setSeleccionados] = useState<ReadonlySet<string>>(new Set());
  const todosRef = useRef<HTMLInputElement>(null);

  const todosMarcados = empleados.length > 0 && seleccionados.size === empleados.length;
  useEffect(() => {
    if (todosRef.current) {
      todosRef.current.indeterminate = seleccionados.size > 0 && !todosMarcados;
    }
  }, [seleccionados, todosMarcados]);

  const marcar = (id: string, marcado: boolean) => {
    setSeleccionados((actuales) => {
      const siguientes = new Set(actuales);
      if (marcado) siguientes.add(id);
      else siguientes.delete(id);
      return siguientes;
    });
  };

  const nombreDe = (id: number) => {
    const empleado = empleados.find((e) => Number(e.id) === id);
    return empleado ? `${empleado.apellido}, ${empleado.nombres}` : `Legajo interno ${id}`;
  };
  const lista = (ids: readonly number[]) =>
    ids.length === 0 ? "ninguno" : ids.map(nombreDe).join(", ");

  return (
    <form action={enviar} aria-labelledby="titulo-confirmacion-masiva"
      className="space-y-4 rounded-lg border border-border bg-surface p-5">
      <h2 id="titulo-confirmacion-masiva" className="text-xl font-semibold">
        Confirmación masiva de la jornada programada
      </h2>
      <p className="text-sm text-text-2">
        Confirma para cada empleado elegido los tramos de su jornada programada en el día
        especial, sin la excepción de ese día. Quien no tiene jornada ese día se saltea y se
        informa; quien ya confirmó no se pisa salvo que marques «Reemplazar confirmaciones
        existentes».
      </p>
      <fieldset disabled={pendiente} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="masiva-dia">Día especial</Label>
            <select id="masiva-dia" name="calendarioId" required value={calendarioId}
              onChange={(evento) => setCalendarioId(evento.target.value)}
              className={claseSelect}>
              <option value="">
                {dias.length === 0 ? "No hay días especiales cargados" : "Seleccioná una opción"}
              </option>
              {dias.map((dia) => (
                <option key={dia.id} value={dia.id}>
                  {`${textoFecha(dia.fecha)} · ${dia.nombre}`}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="masiva-motivo">Motivo de la confirmación</Label>
            <Input id="masiva-motivo" name="motivo" required className="min-h-12 text-base" />
          </div>
        </div>

        <div className="space-y-2">
          <p className="font-medium">Empleados</p>
          <label htmlFor="masiva-todos" className="flex min-h-11 items-center gap-2 text-base">
            <input
              id="masiva-todos"
              ref={todosRef}
              type="checkbox"
              checked={todosMarcados}
              onChange={(evento) =>
                setSeleccionados(evento.target.checked ? new Set(empleados.map((e) => e.id)) : new Set())}
              className="h-5 w-5"
            />
            Seleccionar todos
          </label>
          <ul className="grid gap-1 sm:grid-cols-2">
            {empleados.map((empleado) => (
              <li key={empleado.id}>
                <label htmlFor={`masiva-empleado-${empleado.id}`}
                  className="flex min-h-11 items-center gap-2 text-base">
                  <input
                    id={`masiva-empleado-${empleado.id}`}
                    name="empleadoIds"
                    type="checkbox"
                    value={empleado.id}
                    checked={seleccionados.has(empleado.id)}
                    onChange={(evento) => marcar(empleado.id, evento.target.checked)}
                    className="h-5 w-5"
                  />
                  {`${empleado.apellido}, ${empleado.nombres} · Legajo ${empleado.legajo}`}
                </label>
              </li>
            ))}
          </ul>
          {empleados.length === 0 && (
            <p className="text-sm text-text-2">No hay empleados para elegir.</p>
          )}
        </div>

        <label htmlFor="masiva-reemplazar" className="flex min-h-11 items-center gap-2 text-base">
          <input
            id="masiva-reemplazar"
            name="reemplazar"
            type="checkbox"
            value="1"
            className="h-5 w-5"
          />
          Reemplazar confirmaciones existentes
        </label>

        <Button type="submit" disabled={pendiente || !calendarioId || seleccionados.size === 0}
          className="min-h-12">
          {pendiente ? "Confirmando…" : "Confirmar jornada programada"}
        </Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.resultado && (
        <div role="status" className="space-y-1 rounded-lg border border-border bg-surface-2 p-3 text-sm">
          <p>
            Confirmados: {estado.resultado.confirmadas.length} ({lista(estado.resultado.confirmadas)})
          </p>
          <p>
            Salteados sin jornada programada: {estado.resultado.sinJornada.length} ({lista(estado.resultado.sinJornada)})
          </p>
          <p>
            Salteados por ya confirmados: {estado.resultado.yaConfirmadas.length} ({lista(estado.resultado.yaConfirmadas)})
          </p>
        </div>
      )}
    </form>
  );
}
