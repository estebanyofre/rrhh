"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoRecuperacion {
  readonly error?: string;
  readonly enviada?: boolean;
  readonly email?: string;
}

type AccionRecuperacion = (estado: EstadoRecuperacion, formData: FormData) => Promise<EstadoRecuperacion>;

const INICIAL: EstadoRecuperacion = {};

/** UC-59: pide el correo de recuperación; el aviso es el mismo haya o no cuenta (RN-AUT-16). */
export function FormularioRecuperacion({ accion }: { readonly accion: AccionRecuperacion }) {
  const [estado, enviar, pendiente] = useActionState(accion, INICIAL);
  return (
    <form action={enviar} className="space-y-4" noValidate>
      <fieldset disabled={pendiente} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email-recuperacion">Correo</Label>
          <Input
            id="email-recuperacion"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={estado.email}
            required
            aria-invalid={Boolean(estado.error)}
            aria-describedby={estado.error ? "error-recuperacion" : "ayuda-recuperacion"}
          />
          <p id="ayuda-recuperacion" className="text-sm text-text-2">
            Te enviamos un enlace para crear una contraseña nueva.
          </p>
          {estado.error && (
            <p id="error-recuperacion" role="alert" className="text-[13px] text-coral-strong">
              {estado.error}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" className="h-10 w-full" aria-busy={pendiente}>
          {pendiente ? "Enviando…" : "Enviar enlace"}
        </Button>
      </fieldset>
      {estado.enviada && (
        <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">
          Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña. Revisá tu
          correo (y la carpeta de spam). El enlace vence pronto.
        </p>
      )}
    </form>
  );
}
