"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type EstadoRegistroFalta = { error?: string; guardada?: boolean };
type Opcion = { id: string; nombre: string };

export function FormularioRegistroFalta({ empleados, tipos, accion }: {
  readonly empleados: readonly Opcion[];
  readonly tipos: readonly Opcion[];
  readonly accion: (estado: EstadoRegistroFalta, form: FormData) => Promise<EstadoRegistroFalta>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} className="max-w-xl space-y-4 rounded-lg border bg-surface p-5">
      <fieldset disabled={pendiente} className="space-y-4">
        <legend className="sr-only">Datos de la falta</legend>
        <Selector nombre="empleado" etiqueta="Legajo" opciones={empleados} />
        <Selector nombre="tipo" etiqueta="Tipo de falta" opciones={tipos} />
        <label className="block">Fecha desde <Input name="desde" type="date" required /></label>
        <label className="block">Fecha hasta <Input name="hasta" type="date" required /></label>
        <Button type="submit">{pendiente ? "Registrando…" : "Registrar falta"}</Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <p role="status">{estado.guardada ? "Falta registrada." : ""}</p>
    </form>
  );
}

function Selector({ nombre, etiqueta, opciones }: { nombre: string; etiqueta: string; opciones: readonly Opcion[] }) {
  return (
    <label className="block">
      {etiqueta}
      <select name={nombre} required defaultValue="" className="block min-h-12 w-full rounded-md border border-border-control bg-surface px-3">
        <option value="">Seleccioná una opción</option>
        {opciones.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
      </select>
    </label>
  );
}
