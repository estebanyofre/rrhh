"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

export function FormularioCatalogo({ codigo, accion, children }: {
  readonly codigo: string;
  readonly accion: (estado: string, form: FormData) => Promise<string>;
  readonly children: React.ReactNode;
}) {
  const [error, guardar, pendiente] = useActionState(accion, "");
  return (
    <form action={guardar} className="rounded-lg border bg-surface p-4">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="font-medium">{codigo}</legend>
        {children}
        <Button>{pendiente ? "Guardando…" : "Guardar cambios"}</Button>
      </fieldset>
      {error && <Alerta>{error}</Alerta>}
    </form>
  );
}
