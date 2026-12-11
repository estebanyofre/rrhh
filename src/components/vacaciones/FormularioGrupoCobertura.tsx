"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoGrupo {
  readonly error?: string;
  readonly guardado?: boolean;
  /** RN-VAC-16: conflictos preexistentes informados después de guardar. */
  readonly conflictos?: readonly string[];
}

export interface EmpleadoParaGrupo {
  readonly id: number;
  readonly legajo: string;
  readonly nombre: string;
}

export interface GrupoCoberturaEdicion {
  readonly grupoId: number;
  readonly nombre: string;
  readonly minimo: number;
  readonly integrantes: readonly number[];
}

/**
 * UC-44 (M3.1 · RN-VAC-13): el grupo se arma a mano; la cobertura mínima dice
 * cuántos integrantes tienen que seguir con jornada programada cada día.
 */
export function FormularioGrupoCobertura({ empleados, accion, inicial }: {
  readonly empleados: readonly EmpleadoParaGrupo[];
  readonly accion: (estado: EstadoGrupo, form: FormData) => Promise<EstadoGrupo>;
  readonly inicial: GrupoCoberturaEdicion | null;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});

  return (
    <form action={guardar} className="max-w-2xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      {inicial && <input type="hidden" name="grupoId" value={inicial.grupoId} />}
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <div className="space-y-1">
          <Label htmlFor="grupo-nombre">Nombre del grupo</Label>
          <Input id="grupo-nombre" name="nombre" type="text" required maxLength={60}
            defaultValue={inicial?.nombre ?? ""} className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="grupo-minimo">Cobertura mínima</Label>
          <Input id="grupo-minimo" name="minimo" type="number" required min={1} max={99} step={1}
            defaultValue={inicial?.minimo ?? 1} className="min-h-11" />
        </div>
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Integrantes</legend>
        <p className="text-xs text-text-2">Elegí quién pertenece al grupo. La pertenencia es manual: no sale de la categoría.</p>
        <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border p-3">
          {empleados.map((empleado) => (
            <label key={empleado.id} className="flex min-h-9 items-center gap-2 text-sm">
              <input type="checkbox" name="integrantes" value={empleado.id}
                defaultChecked={inicial?.integrantes.includes(empleado.id)}
                className="size-4" />
              <span>{empleado.nombre} · legajo {empleado.legajo}</span>
            </label>
          ))}
          {empleados.length === 0 && <p className="text-sm text-text-2">No hay empleados activos.</p>}
        </div>
      </fieldset>
      <Button type="submit" disabled={pendiente} className="min-h-11">
        {pendiente ? "Guardando…" : inicial ? "Guardar cambios" : "Crear grupo"}
      </Button>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.guardado && (
        <div role="status" className="space-y-2">
          <p className="text-sm text-text-2">
            {inicial ? "Los cambios del grupo quedaron guardados." : "El grupo quedó creado y activo."}
          </p>
          {estado.conflictos && estado.conflictos.length > 0 && (
            <div className="space-y-1 rounded-lg border border-amber-600/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
              <p className="font-medium">Con las vacaciones ya aprobadas hay días sin la cobertura mínima:</p>
              <ul className="list-disc space-y-1 pl-5">
                {estado.conflictos.map((conflicto) => <li key={conflicto}>{conflicto}</li>)}
              </ul>
              <p className="text-xs">Las solicitudes ya aprobadas no se modifican.</p>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
