"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type EstadoRegistroSancion = { error?: string; guardada?: boolean };
type Opcion = { id: string; nombre: string };

export function FormularioRegistroSancion({ empleados, niveles, accion }: {
  readonly empleados: readonly Opcion[];
  readonly niveles: readonly Opcion[];
  readonly accion: (estado: EstadoRegistroSancion, form: FormData) => Promise<EstadoRegistroSancion>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const selectores = [
    { campo: "empleado", etiqueta: "Legajo", opciones: empleados },
    { campo: "nivel", etiqueta: "Nivel de sanción", opciones: niveles },
  ];
  return (
    <form action={guardar} className="max-w-xl space-y-4 rounded-lg border bg-surface p-5">
      <fieldset disabled={pendiente} className="space-y-4">
        <legend className="font-semibold">Registrar sanción</legend>
        {selectores.map(({ campo, etiqueta, opciones }) => (
          <label className="block" key={campo}>{etiqueta}
            <select name={campo} required defaultValue="" className="block min-h-12 w-full rounded-md border border-border-control bg-surface px-3">
              <option value="">Seleccioná una opción</option>
              {opciones.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
            </select>
          </label>
        ))}
        <label className="block">Fecha del hecho <Input name="hecho" type="date" required /></label>
        <label className="block">Fecha de aplicación <Input name="aplicacion" type="date" required /></label>
        <label className="block">Motivo breve <Input name="titulo" required /></label>
        <label className="block">Descripción (opcional)
          <textarea name="descripcion" rows={3} className="block w-full rounded-md border border-border-control p-2" />
        </label>
        <Button type="submit">{pendiente ? "Registrando…" : "Registrar sanción"}</Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <p role="status">{estado.guardada ? "Sanción registrada." : ""}</p>
    </form>
  );
}
