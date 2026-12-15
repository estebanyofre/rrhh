"use client";

import Link from "next/link";
import { useActionState } from "react";
import { BuscadorEmpleado } from "@/components/personal/BuscadorEmpleado";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export type EstadoRegistroSancion = { error?: string; guardada?: boolean };
type Opcion = { id: string; nombre: string };

export function FormularioRegistroSancion({ niveles, accion }: {
  readonly niveles: readonly Opcion[];
  readonly accion: (estado: EstadoRegistroSancion, form: FormData) => Promise<EstadoRegistroSancion>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const selectores = [
    { campo: "nivel", etiqueta: "Nivel de sanción", opciones: niveles },
  ];
  return (
    <form action={guardar} aria-label="Registrar sanción"
      className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <fieldset disabled={pendiente} className="space-y-4">
        <legend className="sr-only">Datos de la sanción</legend>
        <BuscadorEmpleado id="sancion-empleado" nombre="empleado" etiqueta="Empleado" proposito="sanciones" />
        {selectores.map(({ campo, etiqueta, opciones }) => (
          <div key={campo} className="space-y-1">
            <Label htmlFor={`sancion-${campo}`}>{etiqueta}</Label>
            <select id={`sancion-${campo}`} name={campo} required defaultValue=""
              className="block min-h-12 w-full rounded-sm border border-border-control bg-surface px-3 text-base">
              <option value="">Seleccioná una opción</option>
              {opciones.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
            </select>
          </div>
        ))}
        <div className="space-y-1">
          <Label htmlFor="sancion-hecho">Fecha del hecho</Label>
          <DatePicker id="sancion-hecho" name="hecho" required className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="sancion-aplicacion">Fecha de aplicación</Label>
          <DatePicker id="sancion-aplicacion" name="aplicacion" required className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="sancion-titulo">Motivo breve</Label>
          <Input id="sancion-titulo" name="titulo" required className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="sancion-descripcion">Descripción (opcional)</Label>
          <textarea id="sancion-descripcion" name="descripcion" rows={3}
            className="block w-full rounded-sm border border-border-control bg-surface p-2 text-base" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" className="min-h-12">{pendiente ? "Guardando…" : "Guardar"}</Button>
          <Link href="/disciplina/sanciones" className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Cancelar
          </Link>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <p role="status" className="text-sm text-green">{estado.guardada ? "Sanción registrada." : ""}</p>
    </form>
  );
}
