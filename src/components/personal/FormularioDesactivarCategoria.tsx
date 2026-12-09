"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

export function FormularioDesactivarCategoria({ accion }: {
  readonly accion: (estado: { error?: string }) => Promise<{ error?: string }>;
}) {
  const [estado, desactivar, pendiente] = useActionState(accion, {});
  return (
    <form action={desactivar} aria-labelledby="titulo-desactivar-categoria"
      className="max-w-xl space-y-3 rounded-lg border bg-surface p-5">
      <h2 id="titulo-desactivar-categoria" className="text-lg font-semibold">Desactivar categoría</h2>
      <p className="text-sm text-text-2">La categoría dejará de estar disponible para nuevas asignaciones. Su historial se conserva.</p>
      <Button type="submit" variant="destructive" disabled={pendiente} className="min-h-12">
        {pendiente ? "Desactivando…" : "Desactivar categoría"}
      </Button>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}
