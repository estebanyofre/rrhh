"use client";

import { useActionState, useId, useRef } from "react";
import { KeyRound } from "lucide-react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoEnlaceRecuperacion {
  readonly error?: string;
  readonly enlace?: string;
}

type AccionEnlace = (estado: EstadoEnlaceRecuperacion, formData: FormData) => Promise<EstadoEnlaceRecuperacion>;

/**
 * UC-60 (TK-41): genera el enlace de recuperación de una persona y lo
 * muestra una sola vez, para compartirlo a mano por un canal seguro. El
 * enlace nunca queda en la URL ni se guarda: vence pronto y sirve una vez.
 */
export function AccionRecuperacion({ accion, usuarioId, nombre }: {
  readonly accion: AccionEnlace;
  readonly usuarioId: string;
  readonly nombre: string;
}) {
  const [estado, generar, pendiente] = useActionState(accion, {});
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  const cerrar = () => dialogo.current?.close();

  return (
    <>
      <Button type="button" variant="outline" size="sm" className="min-h-9 gap-1.5"
        onClick={() => dialogo.current?.showModal()}>
        <KeyRound size={16} aria-hidden="true" />
        Restablecer contraseña
      </Button>
      <dialog ref={dialogo} aria-labelledby={idTitulo}
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-dialog backdrop:bg-dark/30">
        <form action={generar} className="space-y-4 p-5">
          <h2 id={idTitulo} className="text-xl font-semibold">Restablecer la contraseña de {nombre}</h2>
          <p className="text-sm text-text-2">
            Se genera un enlace de un solo uso para que cree una contraseña nueva. La contraseña es
            global: sirve para todas las empresas de la persona, pero no activa accesos desactivados
            ni acepta invitaciones pendientes.
          </p>
          <input type="hidden" name="usuario" value={usuarioId} />
          {estado.error && <Alerta>{estado.error}</Alerta>}
          {estado.enlace && (
            <div className="space-y-1">
              <Label htmlFor={`enlace-${usuarioId}`}>Enlace de recuperación (copialo y compartilo solo con la persona)</Label>
              <Input id={`enlace-${usuarioId}`} readOnly value={estado.enlace}
                onFocus={(evento) => evento.currentTarget.select()} />
              <p role="status" className="text-sm text-green">
                El enlace vence pronto y sirve una sola vez. No vuelve a mostrarse.
              </p>
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="min-h-11" disabled={pendiente} onClick={cerrar}>
              {estado.enlace ? "Cerrar" : "Cancelar"}
            </Button>
            {!estado.enlace && (
              <Button type="submit" variant="outline" className="min-h-11" disabled={pendiente}>
                {pendiente ? "Generando…" : "Sí, generar enlace"}
              </Button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
