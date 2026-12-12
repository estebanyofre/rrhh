"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AccionAcceso } from "./tipos";

export function FormularioInvitacion({ accion, textoBoton = "Aceptar invitación" }: {
  readonly accion: AccionAcceso;
  readonly textoBoton?: string;
}) {
  const [estado, enviar, pendiente] = useActionState(accion, { error: null });
  return (
    <form action={enviar} className="space-y-4">
      <Label htmlFor="nueva-password">Nueva contraseña</Label>
      <Input id="nueva-password" name="password" type="password" autoComplete="new-password" minLength={8}
        required aria-describedby="ayuda-password" />
      <p id="ayuda-password" className="text-sm text-text-2">Usá al menos 8 caracteres.</p>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <Button type="submit" disabled={pendiente} aria-busy={pendiente} className="min-h-11 w-full">
        {pendiente ? "Guardando…" : textoBoton}
      </Button>
    </form>
  );
}
