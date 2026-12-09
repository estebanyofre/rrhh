"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { UnidadNegocioResumen } from "@/application/organizacion/ListarUnidades";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Estado = { readonly error?: string; readonly nombre?: string };

export function FormularioNombreUnidad({ unidad, accion, desactivar }: {
  readonly unidad: UnidadNegocioResumen;
  readonly accion: (estado: Estado, datos: FormData) => Promise<Estado>;
  readonly desactivar: (estado: { error?: string }, datos: FormData) => Promise<{ error?: string }>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [estadoBaja, enviarBaja, desactivando] = useActionState(desactivar, {});
  return (
    <section id="editar-unidad" className="max-w-xl scroll-mt-20 space-y-4 rounded-lg border bg-surface p-5">
      <h2 id="titulo-editar-unidad" className="text-xl font-semibold">Editar unidad de negocio</h2>
      <p className="text-sm text-text-2">Código: <strong>{unidad.codigo}</strong></p>
      <form action={guardar} aria-labelledby="titulo-editar-unidad" className="space-y-3">
        <input type="hidden" name="unidad" value={unidad.id} />
        <Label htmlFor="editar-nombre-unidad">Nombre</Label>
        <Input id="editar-nombre-unidad" name="nombre" required disabled={pendiente}
          defaultValue={estado.nombre ?? unidad.nombre} className="min-h-12 text-base"
          aria-describedby={estado.error ? "error-editar-unidad" : undefined} />
        {estado.error && <p id="error-editar-unidad" role="alert" className="text-sm text-coral-strong">{estado.error}</p>}
        <div className="flex items-center gap-4">
          <Button type="submit" disabled={pendiente} className="min-h-12">
            {pendiente ? "Guardando…" : "Guardar nombre"}
          </Button>
          <Link href="/administracion/unidades" className="text-purple underline">Cancelar</Link>
        </div>
      </form>
      {unidad.activa && (
        <form action={enviarBaja} aria-labelledby="titulo-desactivar-unidad" className="space-y-3 border-t pt-4">
          <h3 id="titulo-desactivar-unidad" className="font-semibold">Desactivar unidad</h3>
          <p className="text-sm text-text-2">La unidad quedará inactiva y conservará su código y su registro.</p>
          <input type="hidden" name="unidad" value={unidad.id} />
          <Button type="submit" variant="destructive" className="min-h-12" disabled={desactivando || pendiente}>
            {desactivando ? "Desactivando…" : "Desactivar unidad"}
          </Button>
          {estadoBaja.error && <p role="alert" className="text-sm text-coral-strong">{estadoBaja.error}</p>}
        </form>
      )}
    </section>
  );
}
