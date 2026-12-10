"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoNuevoPrecio {
  readonly datos?: { importe: string; mes: string; motivo: string };
  readonly error?: string;
  readonly guardado?: boolean;
  readonly retroactivo?: boolean;
}

export function FormularioNuevoPrecio({ accion, cancelarHref = "/personal/categorias" }: {
  readonly accion: (estado: EstadoNuevoPrecio, datos: FormData) => Promise<EstadoNuevoPrecio>;
  readonly cancelarHref?: string;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <section id="nuevo-precio" className="max-w-xl scroll-mt-6 rounded-lg border border-border bg-surface p-5 shadow-card">
      <h2 id="titulo-nuevo-precio" className="text-xl font-semibold">Nuevo precio</h2>
      <form action={guardar} aria-labelledby="titulo-nuevo-precio" className="mt-4 space-y-3">
        <fieldset disabled={pendiente} className="space-y-3">
          <legend className="sr-only">Datos del nuevo precio</legend>
          <div className="space-y-1">
            <Label htmlFor="precio-importe">Importe en pesos</Label>
            <Input id="precio-importe" name="importe" inputMode="decimal" required
              defaultValue={estado.datos?.importe} className="min-h-12 text-base" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="precio-mes">Mes de inicio</Label>
            <Input id="precio-mes" name="mes" type="month" required pattern="[0-9]{4}-[0-9]{2}"
              defaultValue={estado.datos?.mes} aria-describedby="precio-mes-ayuda" className="min-h-12 text-base" />
            <p id="precio-mes-ayuda" className="text-sm text-text-2">Formato AAAA-MM. El precio empieza el primer día del mes.</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="precio-motivo">Motivo (opcional)</Label>
            <Input id="precio-motivo" name="motivo" defaultValue={estado.datos?.motivo} className="min-h-12 text-base" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pendiente} className="min-h-12">{pendiente ? "Guardando…" : "Guardar"}</Button>
            <Link href={cancelarHref} className="inline-flex min-h-11 items-center text-sm text-purple underline">
              Cancelar
            </Link>
          </div>
        </fieldset>
        {estado.error && <Alerta>{estado.error}</Alerta>}
        <p role="status" className="text-sm text-green">{estado.guardado ? "Nuevo precio guardado." : ""}
          {estado.retroactivo && " La vigencia es retroactiva; las planillas pagadas no cambian."}</p>
      </form>
    </section>
  );
}
