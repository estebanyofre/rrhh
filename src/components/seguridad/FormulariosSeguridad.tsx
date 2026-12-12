"use client";

import { useActionState, useId, useRef } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import type { InscripcionDobleFactor } from "@/application/shared/DobleFactor";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoActivacionDobleFactor {
  readonly error?: string;
  readonly inscripcion?: InscripcionDobleFactor;
}

export interface EstadoConfirmacionCodigos {
  readonly error?: string;
  readonly codigosRespaldo?: readonly string[];
}

type AccionIniciar = (estado: EstadoActivacionDobleFactor, formData: FormData) => Promise<EstadoActivacionDobleFactor>;
type AccionConfirmar = (estado: EstadoConfirmacionCodigos, formData: FormData) => Promise<EstadoConfirmacionCodigos>;

/** Los códigos de respaldo se muestran una sola vez, tal como salen (UC-65/UC-68). */
export function ListaCodigosRespaldo({ codigos }: { readonly codigos: readonly string[] }) {
  return (
    <div className="space-y-3">
      <Alerta>
        Guardá estos diez códigos en un lugar seguro, fuera de este sistema. Cada uno sirve una
        sola vez para ingresar si no tenés la app, y no vuelven a mostrarse.
      </Alerta>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Códigos de respaldo nuevos">
        {codigos.map((codigo) => (
          <li key={codigo} className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-center font-mono text-sm">
            {codigo}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** UC-65: empieza el alta, muestra el QR y confirma con el primer código. */
export function FormularioActivar({ accionIniciar, accionConfirmar }: {
  readonly accionIniciar: AccionIniciar;
  readonly accionConfirmar: AccionConfirmar;
}) {
  const [estado, iniciar, pendiente] = useActionState(accionIniciar, {});
  if (!estado.inscripcion) {
    return (
      <form action={iniciar} className="space-y-3">
        <p className="text-sm leading-relaxed text-text-2">
          Al activarlo, cada vez que ingreses vas a sumar un código de seis dígitos de tu app
          autenticadora (Google Authenticator, Microsoft Authenticator, Authy, 1Password, etc.).
        </p>
        {estado.error && <Alerta>{estado.error}</Alerta>}
        <Button type="submit" size="lg" className="h-10" disabled={pendiente} aria-busy={pendiente}>
          <ShieldCheck size={16} aria-hidden="true" />
          {pendiente ? "Preparando…" : "Empezar la activación"}
        </Button>
      </form>
    );
  }
  return <ConfirmacionActivacion inscripcion={estado.inscripcion} accionConfirmar={accionConfirmar} />;
}

function ConfirmacionActivacion({ inscripcion, accionConfirmar }: {
  readonly inscripcion: InscripcionDobleFactor;
  readonly accionConfirmar: AccionConfirmar;
}) {
  const [estado, confirmar, pendiente] = useActionState(accionConfirmar, {});
  const router = useRouter();
  const idSecreto = useId();
  const idCodigo = useId();

  if (estado.codigosRespaldo) {
    return (
      <div className="space-y-4">
        <p role="status" className="text-sm font-medium text-green">El doble factor quedó activo.</p>
        <ListaCodigosRespaldo codigos={estado.codigosRespaldo} />
        <Button type="button" size="lg" className="h-10" onClick={() => router.refresh()}>
          Ya los guardé
        </Button>
      </div>
    );
  }

  return (
    <form action={confirmar} className="space-y-4">
      <input type="hidden" name="factorId" value={inscripcion.factorId} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {/* El QR lo genera el proveedor como imagen SVG en data URI. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={inscripcion.codigoQr} alt="Código para escanear con tu app autenticadora" width={180} height={180} className="rounded-lg border border-border bg-surface" />
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-sm leading-relaxed text-text-2">
            Escaneá el código con tu app autenticadora. Si no podés escanearlo, cargá esta clave a mano:
          </p>
          <div className="space-y-1.5">
            <Label htmlFor={idSecreto}>Clave para cargar a mano</Label>
            <Input id={idSecreto} readOnly value={inscripcion.secreto} className="font-mono"
              onFocus={(evento) => evento.currentTarget.select()} />
          </div>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={idCodigo}>Código de la app</Label>
        <Input
          id={idCodigo}
          name="codigo"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          aria-describedby={`${idCodigo}-ayuda`}
        />
        <p id={`${idCodigo}-ayuda`} className="text-[13px] text-text-3">
          Ingresá el código de seis dígitos que muestra la app para confirmar la activación.
        </p>
      </div>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <Button type="submit" size="lg" className="h-10" disabled={pendiente} aria-busy={pendiente}>
        {pendiente ? "Confirmando…" : "Confirmar la activación"}
      </Button>
    </form>
  );
}

/** UC-68: regenera los códigos de respaldo y los muestra una sola vez. */
export function AccionRegenerarCodigos({ accion }: {
  readonly accion: (estado: EstadoConfirmacionCodigos, formData: FormData) => Promise<EstadoConfirmacionCodigos>;
}) {
  const [estado, regenerar, pendiente] = useActionState(accion, {});
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const cerrar = () => dialogo.current?.close();

  return (
    <>
      <Button type="button" variant="outline" size="sm" className="min-h-9 gap-1.5"
        onClick={() => dialogo.current?.showModal()}>
        <KeyRound size={16} aria-hidden="true" />
        Generar códigos nuevos
      </Button>
      <dialog ref={dialogo} aria-labelledby={idTitulo}
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-dialog backdrop:bg-dark/30">
        <form action={regenerar} className="space-y-4 p-5">
          <h2 id={idTitulo} className="text-xl font-semibold">Códigos de respaldo nuevos</h2>
          <p className="text-sm text-text-2">
            Se generan diez códigos nuevos y los anteriores dejan de servir. Los nuevos se muestran
            una sola vez: guardalos antes de cerrar.
          </p>
          {estado.error && <Alerta>{estado.error}</Alerta>}
          {estado.codigosRespaldo && <ListaCodigosRespaldo codigos={estado.codigosRespaldo} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="min-h-11" disabled={pendiente} onClick={cerrar}>
              {estado.codigosRespaldo ? "Cerrar" : "Cancelar"}
            </Button>
            {!estado.codigosRespaldo && (
              <Button type="submit" variant="outline" className="min-h-11" disabled={pendiente}>
                {pendiente ? "Generando…" : "Sí, generar códigos nuevos"}
              </Button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
