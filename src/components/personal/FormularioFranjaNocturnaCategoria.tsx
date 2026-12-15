"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoFranjaNocturnaCategoria {
  readonly datos?: {
    desde: string;
    hasta: string;
    vigenteDesde: string;
    motivo: string;
  };
  readonly error?: string;
  readonly guardado?: boolean;
}

/**
 * TK-68 · UC-77 · RN-LIQ-49: nueva configuración de franja nocturna de una
 * categoría. Viene precargada la franja legal (21:00–06:00); se la puede
 * extender en sentido más favorable, pero no reducir. La configuración
 * anterior no se pisa: queda en el historial. Sin tasas en este formulario.
 */
export function FormularioFranjaNocturnaCategoria({ accion, cancelarHref }: {
  readonly accion: (estado: EstadoFranjaNocturnaCategoria, datos: FormData) => Promise<EstadoFranjaNocturnaCategoria>;
  readonly cancelarHref: string;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <section className="max-w-xl rounded-lg border border-border bg-surface p-5 shadow-card">
      <h2 className="text-xl font-semibold">Nueva configuración de franja nocturna</h2>
      <form action={guardar} className="mt-4 space-y-3">
        <fieldset disabled={pendiente} className="space-y-3">
          <legend className="sr-only">Datos de la nueva configuración de franja nocturna</legend>
          <div className="space-y-1">
            <Label htmlFor="franja-nocturna-desde">Inicio de la franja</Label>
            <Input id="franja-nocturna-desde" name="desde" type="time" required
              defaultValue={estado.datos?.desde ?? "21:00"}
              aria-describedby="franja-nocturna-ayuda" className="min-h-12 text-base" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="franja-nocturna-hasta">Fin de la franja</Label>
            <Input id="franja-nocturna-hasta" name="hasta" type="time" required
              defaultValue={estado.datos?.hasta ?? "06:00"}
              aria-describedby="franja-nocturna-ayuda" className="min-h-12 text-base" />
            <p id="franja-nocturna-ayuda" className="text-sm text-text-2">
              Por defecto rige la franja legal de 21:00 a 06:00. Podés extenderla (por ejemplo, 20:00 a 07:00),
              pero no reducir la legal: el inicio no pasa de las 21:00 ni el fin baja de las 06:00.
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="franja-nocturna-vigencia">Rige desde</Label>
            <DatePicker id="franja-nocturna-vigencia" name="vigenteDesde" required
              defaultValue={estado.datos?.vigenteDesde} className="min-h-12 text-base" />
            <p className="text-sm text-text-2">La configuración anterior cierra el día previo a esta fecha y queda en el historial.</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="franja-nocturna-motivo">Motivo (opcional)</Label>
            <Input id="franja-nocturna-motivo" name="motivo" defaultValue={estado.datos?.motivo} className="min-h-12 text-base" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pendiente} className="min-h-12">{pendiente ? "Guardando…" : "Guardar"}</Button>
            <Link href={cancelarHref} className="inline-flex min-h-11 items-center text-sm text-purple underline">
              Cancelar
            </Link>
          </div>
        </fieldset>
        {estado.error && <Alerta>{estado.error}</Alerta>}
        <p role="status" className="text-sm text-green">{estado.guardado ? "Configuración de franja nocturna guardada." : ""}</p>
      </form>
    </section>
  );
}
