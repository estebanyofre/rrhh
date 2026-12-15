"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";
import type { HorasExtraCategoriaVista } from "@/application/liquidacion/GestionarHorasExtraCategoria";

export interface EstadoHorasExtraCategoria {
  readonly datos?: {
    alcance: string;
    umbralMinutos: string;
    divisorHoras: string;
    vigenteDesde: string;
    motivo: string;
  };
  readonly error?: string;
  readonly guardado?: boolean;
}

/**
 * TK-67: nueva configuración de horas extra de una categoría. El criterio
 * es diario o mensual (excluyentes) y el umbral va en minutos; el divisor
 * solo se pide en categorías de modalidad mensual, donde es independiente
 * del umbral. La configuración anterior no se pisa: queda en el historial.
 */
export function FormularioHorasExtraCategoria({ accion, modalidadCategoria, cancelarHref }: {
  readonly accion: (estado: EstadoHorasExtraCategoria, datos: FormData) => Promise<EstadoHorasExtraCategoria>;
  readonly modalidadCategoria: HorasExtraCategoriaVista["modalidadCategoria"];
  readonly cancelarHref: string;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const esMensual = modalidadCategoria === "MENSUAL";
  return (
    <section className="max-w-xl rounded-lg border border-border bg-surface p-5 shadow-card">
      <h2 className="text-xl font-semibold">Nueva configuración de horas extra</h2>
      <form action={guardar} className="mt-4 space-y-3">
        <fieldset disabled={pendiente} className="space-y-3">
          <legend className="sr-only">Datos de la nueva configuración de horas extra</legend>
          <div className="space-y-1">
            <Label htmlFor="horas-extra-alcance">Criterio</Label>
            <select id="horas-extra-alcance" name="alcance" required
              defaultValue={estado.datos?.alcance ?? "DIARIO"}
              className="min-h-12 w-full rounded-sm border border-border-control bg-surface px-3 text-base">
              <option value="DIARIO">Diario</option>
              <option value="MENSUAL">Mensual</option>
            </select>
            <p className="text-sm text-text-2">Un solo criterio rige por vigencia: el excedente diario o el mensual, no ambos.</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="horas-extra-umbral">Umbral en minutos</Label>
            <Input id="horas-extra-umbral" name="umbralMinutos" type="number" min="0" step="1" inputMode="numeric" required
              defaultValue={estado.datos?.umbralMinutos}
              aria-describedby="horas-extra-umbral-ayuda" className="min-h-12 text-base"
              placeholder="480" />
            <p id="horas-extra-umbral-ayuda" className="text-sm text-text-2">
              Minutos a partir de los cuales el excedente cuenta como hora extra (diario: hasta 1440; mensual: hasta 44640).
            </p>
          </div>
          {esMensual ? (
            <div className="space-y-1">
              <Label htmlFor="horas-extra-divisor">Divisor de horas</Label>
              <Input id="horas-extra-divisor" name="divisorHoras" type="number" min="1" step="1" inputMode="numeric" required
                defaultValue={estado.datos?.divisorHoras}
                aria-describedby="horas-extra-divisor-ayuda" className="min-h-12 text-base"
                placeholder="240" />
              <p id="horas-extra-divisor-ayuda" className="text-sm text-text-2">
                Propio de esta categoría e independiente del umbral: el valor hora se deriva dividiendo el básico por este divisor.
              </p>
            </div>
          ) : (
            <>
              <input type="hidden" name="divisorHoras" value="" />
              <p className="text-sm text-text-2">
                Esta categoría es por hora: no lleva divisor, porque su precio ya es por hora.
              </p>
            </>
          )}
          <div className="space-y-1">
            <Label htmlFor="horas-extra-vigencia">Rige desde</Label>
            <DatePicker id="horas-extra-vigencia" name="vigenteDesde" required
              defaultValue={estado.datos?.vigenteDesde} className="min-h-12 text-base" />
            <p className="text-sm text-text-2">La configuración anterior cierra el día previo a esta fecha y queda en el historial.</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="horas-extra-motivo">Motivo (opcional)</Label>
            <Input id="horas-extra-motivo" name="motivo" defaultValue={estado.datos?.motivo} className="min-h-12 text-base" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pendiente} className="min-h-12">{pendiente ? "Guardando…" : "Guardar"}</Button>
            <Link href={cancelarHref} className="inline-flex min-h-11 items-center text-sm text-purple underline">
              Cancelar
            </Link>
          </div>
        </fieldset>
        {estado.error && <Alerta>{estado.error}</Alerta>}
        <p role="status" className="text-sm text-green">{estado.guardado ? "Configuración de horas extra guardada." : ""}</p>
      </form>
    </section>
  );
}
