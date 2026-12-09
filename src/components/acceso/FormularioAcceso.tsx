"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Alerta } from "@/components/ui/alerta";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AccionAcceso, EstadoAcceso } from "./tipos";

const INICIAL: EstadoAcceso = { error: null };

interface Props {
  readonly accion: AccionAcceso;
  readonly next: string;
}

export function FormularioAcceso({ accion, next }: Props) {
  const [estado, enviar, pendiente] = useActionState(accion, INICIAL);
  const errorGeneral = estado.campo === "general" || estado.campo === undefined ? estado.error : null;

  return (
    <form action={enviar} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <fieldset disabled={pendiente} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Correo</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={estado.email}
            required
            aria-invalid={estado.campo === "email"}
            aria-describedby={estado.campo === "email" ? "error-email" : undefined}
          />
          {estado.campo === "email" && (
            <p id="error-email" role="alert" className="text-[13px] text-coral-strong">
              {estado.error}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Contraseña</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={estado.campo === "password"}
            aria-describedby={estado.campo === "password" ? "error-password" : undefined}
          />
          {estado.campo === "password" && (
            <p id="error-password" role="alert" className="text-[13px] text-coral-strong">
              {estado.error}
            </p>
          )}
        </div>

        {errorGeneral && <Alerta>{errorGeneral}</Alerta>}

        <Button type="submit" size="lg" className="h-10 w-full" aria-busy={pendiente}>
          {pendiente ? "Entrando…" : "Entrar"}
        </Button>
      </fieldset>
    </form>
  );
}

