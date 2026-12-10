"use client";

import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type Estado = { mensaje?: string; error?: string };
export type AccionLinea = (estado: Estado, form: FormData) => Promise<Estado>;

export function FormulariosLineaPlanilla({ accion, periodoId, empleadoId, formas }: {
  accion: AccionLinea; periodoId: number; empleadoId: number; formas: { id: number; nombre: string }[];
}) {
  const id = useId();
  const [ajuste, enviarAjuste, ajustando] = useActionState(accion, {});
  const [forma, enviarForma, cambiando] = useActionState(accion, {});
  const campo = "w-full rounded-sm border border-border-control bg-surface px-2 py-1";
  return (
    <div className="mt-4 space-y-4">
      <form aria-labelledby={`${id}-ajuste`} action={enviarAjuste} className="space-y-2">
        <p id={`${id}-ajuste`} className="font-semibold">Agregar ajuste</p>
        <input type="hidden" name="tipo" value="AJUSTE" />
        <input type="hidden" name="periodoId" value={periodoId} />
        <input type="hidden" name="empleadoId" value={empleadoId} />
        <Label htmlFor={`${id}-descripcion`}>Descripción</Label>
        <input name="descripcion" id={`${id}-descripcion`} required className={campo} />
        <Label htmlFor={`${id}-importe`}>Importe (negativo para descontar)</Label>
        <input name="importe" id={`${id}-importe`} inputMode="decimal" required className={campo} />
        <Button type="submit" size="sm" disabled={ajustando || cambiando}>Guardar ajuste</Button>
        {ajuste.error && <p role="alert">{ajuste.error}</p>}
        {ajuste.mensaje && <p role="status">{ajuste.mensaje}</p>}
      </form>
      <form aria-labelledby={`${id}-forma-titulo`} action={enviarForma} className="space-y-2">
        <p id={`${id}-forma-titulo`} className="font-semibold">Cambiar forma de pago</p>
        <input type="hidden" name="tipo" value="FORMA_PAGO" />
        <input type="hidden" name="periodoId" value={periodoId} />
        <input type="hidden" name="empleadoId" value={empleadoId} />
        <Label htmlFor={`${id}-forma`}>Nueva forma de pago</Label>
        <select id={`${id}-forma`} name="formaPagoId" defaultValue="" required className={campo}>
          <option value="" disabled>Elegí una forma de pago</option>
          {formas.map((opcion) => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}
        </select>
        <Button type="submit" size="sm" disabled={ajustando || cambiando}>Guardar forma de pago</Button>
        {forma.error && <p role="alert">{forma.error}</p>}
        {forma.mensaje && <p role="status">{forma.mensaje}</p>}
      </form>
    </div>
  );
}
