"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { UnidadNegocioResumen } from "@/application/organizacion/ListarUnidades";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Estado = { readonly error?: string; readonly nombre?: string };

export function FormularioNombreUnidad({ unidad, accion }: {
  readonly unidad: UnidadNegocioResumen;
  readonly accion: (estado: Estado, datos: FormData) => Promise<Estado>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} aria-label={`Editar ${unidad.nombre}`}
      className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <input type="hidden" name="unidad" value={unidad.id} />
      <p className="text-sm text-text-2">Código: <strong className="text-text">{unidad.codigo}</strong></p>
      <div className="space-y-1">
        <Label htmlFor="editar-nombre-unidad">Nombre</Label>
        <Input id="editar-nombre-unidad" name="nombre" required disabled={pendiente}
          defaultValue={estado.nombre ?? unidad.nombre} className="min-h-12 text-base"
          aria-describedby={estado.error ? "error-editar-unidad" : undefined} />
        {estado.error && <p id="error-editar-unidad" role="alert" className="text-sm text-coral-strong">{estado.error}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : "Guardar"}
        </Button>
        <Link href="/administracion/unidades" className="inline-flex min-h-11 items-center text-sm text-purple underline">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
