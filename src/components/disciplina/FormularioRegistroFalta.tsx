"use client";

import Link from "next/link";
import { useActionState } from "react";
import { BuscadorEmpleado } from "@/components/personal/BuscadorEmpleado";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type EstadoRegistroFalta = { error?: string; guardada?: boolean };
type Opcion = { id: string; nombre: string };

export function FormularioRegistroFalta({ tipos, accion }: {
  readonly tipos: readonly Opcion[];
  readonly accion: (estado: EstadoRegistroFalta, form: FormData) => Promise<EstadoRegistroFalta>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} aria-label="Registrar falta"
      className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <fieldset disabled={pendiente} className="space-y-4">
        <legend className="sr-only">Datos de la falta</legend>
        <BuscadorEmpleado id="falta-empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" />
        <Selector nombre="tipo" etiqueta="Tipo de falta" opciones={tipos} />
        <div className="space-y-1">
          <Label htmlFor="falta-desde">Fecha desde</Label>
          <Input id="falta-desde" name="desde" type="date" required className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="falta-hasta">Fecha hasta</Label>
          <Input id="falta-hasta" name="hasta" type="date" required className="min-h-12 text-base" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" className="min-h-12">{pendiente ? "Guardando…" : "Guardar"}</Button>
          <Link href="/disciplina/faltas" className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Cancelar
          </Link>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <p role="status" className="text-sm text-green">{estado.guardada ? "Falta registrada." : ""}</p>
    </form>
  );
}

function Selector({ nombre, etiqueta, opciones }: { nombre: string; etiqueta: string; opciones: readonly Opcion[] }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={`falta-${nombre}`}>{etiqueta}</Label>
      <select id={`falta-${nombre}`} name={nombre} required defaultValue=""
        className="block min-h-12 w-full rounded-sm border border-border-control bg-surface px-3 text-base">
        <option value="">Seleccioná una opción</option>
        {opciones.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
      </select>
    </div>
  );
}
