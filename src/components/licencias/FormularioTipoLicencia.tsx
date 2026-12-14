"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoTipoLicencia {
  readonly error?: string;
  readonly guardado?: boolean;
}

const selectClase = "min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm";

/** UC-85 · RN-LIC-01: alta o edición de un tipo del catálogo por código. */
export function FormularioTipoLicencia({ accion }: {
  readonly accion: (estado: EstadoTipoLicencia, form: FormData) => Promise<EstadoTipoLicencia>;
}) {
  const [estado, enviar, pendiente] = useActionState(accion, {} as EstadoTipoLicencia);
  return (
    <form action={enviar} className="space-y-4 rounded-lg border border-border bg-surface p-4 shadow-card">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="tipo-codigo">Código</Label>
          <Input id="tipo-codigo" name="codigo" type="text" required className="min-h-11" placeholder="P. ej. EXAMEN_FINAL" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="tipo-nombre">Nombre visible</Label>
          <Input id="tipo-nombre" name="nombre" type="text" required className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="tipo-unidad">Unidad de cómputo</Label>
          <select id="tipo-unidad" name="unidad" className={selectClase} defaultValue="CORRIDOS">
            <option value="CORRIDOS">Días corridos</option>
            <option value="HABILES">Días hábiles</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="tipo-categoria">Categoría</Label>
          <select id="tipo-categoria" name="categoria" className={selectClase} defaultValue="ESPECIAL">
            <option value="ESPECIAL">Licencia especial</option>
            <option value="ENFERMEDAD_INCULPABLE">Enfermedad inculpable</option>
            <option value="MATERNIDAD">Maternidad</option>
            <option value="OTRA">Otra</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="tipo-dias">Días de referencia (vacío = variable)</Label>
          <Input id="tipo-dias" name="dias" type="number" min="1" step="1" className="min-h-11" />
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm text-text">
          <input type="checkbox" name="remunerada" value="1" defaultChecked className="min-h-5 min-w-5" />
          Remunerada
        </label>
        <label className="flex items-center gap-2 text-sm text-text">
          <input type="checkbox" name="exigeCertificado" value="1" className="min-h-5 min-w-5" />
          Exige certificado médico
        </label>
      </div>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.guardado && (
        <p role="status" className="rounded-lg border border-emerald-600/40 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200">
          Tipo guardado.
        </p>
      )}
      <Button type="submit" className="min-h-11" disabled={pendiente}>
        {pendiente ? "Guardando…" : "Guardar tipo"}
      </Button>
    </form>
  );
}
