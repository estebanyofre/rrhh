"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoAsignacionLaboral {
  readonly datos?: {
    establecimiento?: string;
    regimen?: string;
    convenio?: string;
    fuente?: string;
    validadoPor?: string;
    vigenteDesde?: string;
    motivo?: string;
  };
  readonly error?: string;
}

const claseSelect =
  "min-h-12 w-full rounded-sm border border-border-control bg-surface px-3";

/** TK-70 · UC-82: formulario de asignación laboral (RN-LAB-01/02). */
export function FormularioAsignacionLaboral({ accion, establecimientos }: {
  readonly accion: (estado: EstadoAsignacionLaboral, datos: FormData) => Promise<EstadoAsignacionLaboral>;
  readonly establecimientos: readonly { readonly id: number; readonly nombre: string }[];
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const datos = estado.datos ?? {};
  return (
    <form action={guardar} aria-labelledby="titulo-asignacion-laboral" className="max-w-xl space-y-4 rounded-lg border bg-surface p-5">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="sr-only">Nueva asignación laboral</legend>
        <div className="space-y-1">
          <Label htmlFor="laboral-establecimiento">Establecimiento (opcional)</Label>
          <select id="laboral-establecimiento" name="establecimiento" defaultValue={datos.establecimiento ?? ""} className={claseSelect}>
            <option value="">Sin establecimiento</option>
            {establecimientos.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="laboral-regimen">Régimen laboral</Label>
          <Input id="laboral-regimen" name="regimen" required defaultValue={datos.regimen ?? ""}
            className="min-h-12 text-base" placeholder="Relación de dependencia — régimen general" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="laboral-convenio">Convenio (opcional)</Label>
          <Input id="laboral-convenio" name="convenio" defaultValue={datos.convenio ?? ""} className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="laboral-fuente">Fuente</Label>
          <Input id="laboral-fuente" name="fuente" required defaultValue={datos.fuente ?? ""}
            className="min-h-12 text-base" aria-describedby="laboral-fuente-ayuda" />
          <p id="laboral-fuente-ayuda" className="text-sm text-text-2">Contrato, acuerdo homologado u otro respaldo validado.</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="laboral-validado-por">Validado por (opcional)</Label>
          <Input id="laboral-validado-por" name="validadoPor" defaultValue={datos.validadoPor ?? ""} className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="laboral-vigencia">Vigente desde</Label>
          <DatePicker id="laboral-vigencia" name="vigenteDesde" required defaultValue={datos.vigenteDesde}
            className="min-h-12 text-base" aria-describedby="laboral-vigencia-ayuda" />
          <p id="laboral-vigencia-ayuda" className="text-sm text-text-2">La asignación anterior termina el día previo.</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="laboral-motivo">Motivo (opcional)</Label>
          <Input id="laboral-motivo" name="motivo" defaultValue={datos.motivo ?? ""} className="min-h-12 text-base" />
        </div>
        <Button type="submit" disabled={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : "Guardar asignación laboral"}
        </Button>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}
