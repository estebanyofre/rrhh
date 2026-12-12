"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { CodigoPerfil } from "@/application/shared/ContextoUsuario";
import type { UnidadNegocioResumen } from "@/application/organizacion/ListarUnidades";
import { ETIQUETA_PERFIL } from "@/components/layout/perfil";
import { BuscadorEmpleado } from "@/components/personal/BuscadorEmpleado";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoInvitacion {
  readonly error?: string;
  readonly enviada?: boolean;
  /** TK-39: el destinatario ya tenía cuenta; la membresía quedó pendiente de su aceptación. */
  readonly pendiente?: boolean;
  readonly enlace?: string;
}

export function FormularioInvitarUsuario({ accion, perfiles, unidades }: {
  readonly accion: (estado: EstadoInvitacion, form: FormData) => Promise<EstadoInvitacion>;
  readonly perfiles: readonly CodigoPerfil[];
  readonly unidades: readonly UnidadNegocioResumen[];
}) {
  const [estado, enviar, pendiente] = useActionState(accion, {});
  const [perfil, setPerfil] = useState("");
  return (
    <form action={enviar} aria-label="Invitar usuario" className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <fieldset disabled={pendiente} className="space-y-4">
        <legend className="sr-only">Datos del nuevo usuario</legend>
        <div className="space-y-1">
          <Label htmlFor="nombres">Nombres</Label>
          <Input id="nombres" name="nombres" required className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="apellido">Apellido</Label>
          <Input id="apellido" name="apellido" required className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="email">Correo del destinatario</Label>
          <Input id="email" name="email" type="email" autoCapitalize="none" spellCheck={false}
            autoComplete="off" required className="min-h-12 text-base" />
        </div>
        <label className="flex min-h-12 items-center gap-3 text-sm">
          <input type="checkbox" name="enviarCorreo" value="si" className="size-5" />
          Enviar la invitación por correo (sujeto al límite de envíos del plan gratuito)
        </label>
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Perfil</legend>
          {perfiles.map((codigo) => (
            <label key={codigo} className="flex min-h-12 items-center gap-3 text-sm">
              <input type="radio" name="perfil" value={codigo} required checked={perfil === codigo}
                onChange={() => setPerfil(codigo)} />
              {ETIQUETA_PERFIL[codigo]}
            </label>
          ))}
        </fieldset>
        <BuscadorEmpleado id="legajo-invitacion" nombre="empleadoId" etiqueta="Legajo (opcional)"
          proposito="invitacion" requerido={false}
          ayuda="Dejalo vacío para no vincular un legajo. Solo aparecen legajos sin usuario." />
        {perfil === "JEFE_UNIDAD" && (
          <fieldset>
            <legend className="text-sm font-medium">Unidades de negocio (al menos una)</legend>
            {unidades.length === 0 && <p className="text-sm">No hay unidades de negocio disponibles.</p>}
            {unidades.map(({ id, codigo, nombre }) => (
              <label key={id} className="flex min-h-12 items-center gap-3 text-sm">
                <input type="checkbox" name="unidad" value={id} />
                {codigo} · {nombre}
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pendiente} aria-busy={pendiente} className="min-h-12">
            {pendiente ? "Guardando…" : "Guardar"}
          </Button>
          <Link href="/administracion/usuarios" className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Cancelar
          </Link>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.enlace && (
        <div className="space-y-1">
          <Label htmlFor="enlace-invitacion">Enlace de invitación (copialo y compartilo)</Label>
          <Input id="enlace-invitacion" readOnly value={estado.enlace} onFocus={(evento) => evento.currentTarget.select()} />
          <p role="status" className="text-sm text-green">
            Usuario creado. El enlace vence pronto: envialo a la persona para que cree su contraseña.
          </p>
        </div>
      )}
      {!estado.enlace && (
        <p role="status" className="text-sm text-green">
          {estado.pendiente
            ? "Listo: ya tiene una cuenta. Al entrar va a ver esta empresa en sus invitaciones pendientes para aceptarla."
            : estado.enviada ? "Invitación enviada." : ""}
        </p>
      )}
    </form>
  );
}
