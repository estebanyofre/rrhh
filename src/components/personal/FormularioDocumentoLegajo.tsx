"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function FormularioDocumentoLegajo({ accion }: {
  readonly accion: (estado: string, datos: FormData) => Promise<string>;
}) {
  const [error, adjuntar, pendiente] = useActionState(accion, "");
  return (
    <form action={adjuntar} className="space-y-3">
      <Label htmlFor="archivo-legajo">Archivo del legajo</Label>
      <p id="ayuda-archivo" className="text-sm text-text-2">PDF, JPG, PNG o WEBP. Hasta 10 MB.</p>
      <input id="archivo-legajo" name="archivo" type="file" required aria-describedby="ayuda-archivo"
        accept="application/pdf,image/jpeg,image/png,image/webp" className="block max-w-full" />
      <Button disabled={pendiente}>{pendiente ? "Adjuntando…" : "Adjuntar documento"}</Button>
      {error && <Alerta>{error}</Alerta>}
    </form>
  );
}
