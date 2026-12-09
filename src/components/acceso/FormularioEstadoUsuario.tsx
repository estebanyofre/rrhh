"use client";

import { useActionState } from "react";
import type { UsuarioResumen } from "@/application/identidad/ListarUsuarios";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

export function FormularioEstadoUsuario({ usuario, accion }: {
  readonly usuario: UsuarioResumen;
  readonly accion: (estado: { error?: string }, datos: FormData) => Promise<{ error?: string }>;
}) {
  const [estado, enviar, pendiente] = useActionState(accion, {});
  return (
    <section className="max-w-xl space-y-3 rounded-lg border bg-surface p-5">
      <h2 id="titulo-estado-usuario" className="text-lg font-semibold">Estado del usuario</h2>
      <p className="text-sm text-text-2">
        {usuario.activo
          ? "Si desactivás a este usuario, perderá el acceso aunque tenga una sesión abierta. Se conserva su registro."
          : "Si activás a este usuario, recuperará el acceso con su perfil y alcance actuales."}
      </p>
      <form action={enviar} aria-labelledby="titulo-estado-usuario" className="space-y-3">
        <input type="hidden" name="usuario" value={usuario.id} />
        <input type="hidden" name="activo" value={String(!usuario.activo)} />
        <Button type="submit" variant={usuario.activo ? "destructive" : "outline"}
          disabled={pendiente} aria-busy={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : usuario.activo ? "Desactivar usuario" : "Activar usuario"}
        </Button>
        {estado.error && <Alerta>{estado.error}</Alerta>}
      </form>
    </section>
  );
}
