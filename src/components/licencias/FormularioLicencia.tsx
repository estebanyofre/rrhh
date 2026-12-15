"use client";

import { useActionState, useState } from "react";
import type { TipoLicenciaVista } from "@/application/licencias/GestionarTiposLicencia";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoSolicitudLicencia {
  readonly error?: string;
  readonly guardada?: boolean;
}

interface Props {
  readonly tipos: readonly TipoLicenciaVista[];
  readonly empleadoId: number;
  readonly accion: (estado: EstadoSolicitudLicencia, form: FormData) => Promise<EstadoSolicitudLicencia>;
}

const selectClase = "min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm";

/** UC-86 · RN-LIC-02: solicitud propia o carga autorizada de una licencia. */
export function FormularioLicencia({ tipos, empleadoId, accion }: Props) {
  const [estado, enviar, pendiente] = useActionState(accion, {} as EstadoSolicitudLicencia);
  const [tipoId, setTipoId] = useState<string>(tipos[0] ? String(tipos[0].id) : "");
  const tipoElegido = tipos.find((t) => String(t.id) === tipoId);

  return (
    <form action={enviar} className="space-y-4 rounded-lg border border-border bg-surface p-4 shadow-card">
      <input type="hidden" name="empleadoId" value={empleadoId} />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="tipoLicencia">Tipo de licencia</Label>
          <select id="tipoLicencia" name="tipoLicenciaId" required className={selectClase}
            value={tipoId} onChange={(e) => setTipoId(e.target.value)}>
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>{t.nombre}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="licencia-desde">Desde</Label>
          <DatePicker id="licencia-desde" name="desde" required className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="licencia-hasta">Hasta</Label>
          <DatePicker id="licencia-hasta" name="hasta" required className="min-h-11" />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="licencia-motivo">Motivo (opcional)</Label>
        <Input id="licencia-motivo" name="motivo" type="text" className="min-h-11"
          placeholder="Texto libre breve; en enfermedad no pongas el diagnóstico" />
      </div>
      {tipoElegido?.exigeCertificado && (
        <label className="flex items-center gap-2 text-sm text-text">
          <input type="checkbox" name="certificadoPresentado" value="1" className="min-h-5 min-w-5" />
          Certificado médico presentado (lo revisa RRHH al aprobar)
        </label>
      )}
      {tipoElegido && tipoElegido.dias !== null && (
        <p className="text-sm text-text-2">
          Referencia del tipo: {tipoElegido.dias} días {tipoElegido.unidad === "HABILES" ? "hábiles" : "corridos"}
          {tipoElegido.remunerada ? ", remunerada" : ", sin remunerar"}.
        </p>
      )}
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.guardada && (
        <p role="status" className="rounded-lg border border-emerald-600/40 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200">
          Solicitud guardada. Queda pendiente de revisión.
        </p>
      )}
      <Button type="submit" className="min-h-11" disabled={pendiente || tipos.length === 0}>
        {pendiente ? "Guardando…" : "Guardar solicitud"}
      </Button>
    </form>
  );
}
