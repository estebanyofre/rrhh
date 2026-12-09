"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoAltaUnidad {
  readonly codigo?: string;
  readonly nombre?: string;
  readonly errorCodigo?: string;
  readonly errorNombre?: string;
  readonly error?: string;
  readonly creada?: boolean;
}

export function FormularioAltaUnidad({ accion }: {
  readonly accion: (estado: EstadoAltaUnidad, datos: FormData) => Promise<EstadoAltaUnidad>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <section className="max-w-xl space-y-4 rounded-lg border bg-surface p-5 shadow-card">
      <h2 id="titulo-alta-unidad" className="text-xl font-semibold">Nueva unidad de negocio</h2>
      <form action={guardar} aria-labelledby="titulo-alta-unidad" className="space-y-4">
        <fieldset disabled={pendiente} className="space-y-4">
          <legend className="sr-only">Datos de la unidad de negocio</legend>
          <div className="space-y-1">
            <Label htmlFor="codigo-unidad">Código</Label>
            <Input id="codigo-unidad" name="codigo" required defaultValue={estado.codigo} className="min-h-12 text-base"
              aria-invalid={Boolean(estado.errorCodigo)}
              aria-describedby={estado.errorCodigo ? "ayuda-codigo-unidad error-codigo-unidad" : "ayuda-codigo-unidad"} />
            <p id="ayuda-codigo-unidad" className="text-sm text-text-2">El código no se puede cambiar después del alta.</p>
            {estado.errorCodigo && <p id="error-codigo-unidad" role="alert" className="text-sm text-coral-strong">{estado.errorCodigo}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="nombre-unidad">Nombre</Label>
            <Input id="nombre-unidad" name="nombre" required defaultValue={estado.nombre} className="min-h-12 text-base"
              aria-invalid={Boolean(estado.errorNombre)} aria-describedby={estado.errorNombre ? "error-nombre-unidad" : undefined} />
            {estado.errorNombre && <p id="error-nombre-unidad" role="alert" className="text-sm text-coral-strong">{estado.errorNombre}</p>}
          </div>
          <Button type="submit" disabled={pendiente} className="min-h-12">
            {pendiente ? "Guardando…" : "Crear unidad"}
          </Button>
        </fieldset>
        {estado.error && <Alerta>{estado.error}</Alerta>}
        <p role="status" className="text-sm text-green">{estado.creada ? "Unidad de negocio creada." : ""}</p>
      </form>
    </section>
  );
}
