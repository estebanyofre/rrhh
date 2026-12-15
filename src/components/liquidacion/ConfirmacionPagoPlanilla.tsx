"use client";

import { useActionState, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/DatePicker";

export function ConfirmacionPagoPlanilla({ accion, periodoId }: {
  accion: (estado: string, form: FormData) => Promise<string>;
  periodoId: number;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [error, enviar, pendiente] = useActionState(accion, "");
  return (
    <>
      <Button type="button" onClick={() => modal.current?.showModal()}>Confirmar pago</Button>
      <dialog ref={modal} aria-labelledby={`${id}-titulo`} aria-describedby={`${id}-aviso`}
        className="m-auto w-[calc(100%-2rem)] max-w-md overscroll-contain rounded-lg border border-border bg-surface p-6 text-foreground backdrop:bg-dark/50">
        <h2 id={`${id}-titulo`} className="text-lg font-semibold">Confirmar pago de la planilla</h2>
        <p id={`${id}-aviso`} className="mt-2 text-sm">El cierre es definitivo y no se puede deshacer. Las correcciones se hacen en el período siguiente.</p>
        <form action={enviar} className="mt-4 space-y-3">
          <input type="hidden" name="periodoId" value={periodoId} />
          <Label htmlFor={id}>Fecha de pago</Label>
          <DatePicker id={id} name="fechaPago" required className="block w-full rounded border border-border-control bg-surface p-2" />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" autoFocus onClick={() => modal.current?.close()}>Cancelar</Button>
            <Button type="submit" disabled={pendiente}>{pendiente ? "Confirmando…" : "Confirmar cierre"}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
