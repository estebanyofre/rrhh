"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoEstablecimiento {
  readonly datos?: { codigo?: string; nombre?: string; jurisdiccion?: string };
  readonly error?: string;
}

/** TK-70 · UC-83: alta de establecimiento (RN-LAB-04). */
export function FormularioEstablecimiento({ accion }: {
  readonly accion: (estado: EstadoEstablecimiento, datos: FormData) => Promise<EstadoEstablecimiento>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const datos = estado.datos ?? {};
  return (
    <form action={guardar} aria-labelledby="titulo-establecimiento" className="max-w-xl space-y-4 rounded-lg border bg-surface p-5">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="sr-only">Nuevo establecimiento</legend>
        <div className="space-y-1">
          <Label htmlFor="establecimiento-codigo">Código</Label>
          <Input id="establecimiento-codigo" name="codigo" required defaultValue={datos.codigo ?? ""} className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="establecimiento-nombre">Nombre</Label>
          <Input id="establecimiento-nombre" name="nombre" required defaultValue={datos.nombre ?? ""} className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="establecimiento-jurisdiccion">Jurisdicción (opcional)</Label>
          <Input id="establecimiento-jurisdiccion" name="jurisdiccion" defaultValue={datos.jurisdiccion ?? ""} className="min-h-12 text-base" />
        </div>
        <Button type="submit" disabled={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : "Crear establecimiento"}
        </Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}
