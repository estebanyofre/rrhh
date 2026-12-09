"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { UsuarioResumen } from "@/application/identidad/ListarUsuarios";
import type { CodigoPerfil } from "@/application/shared/ContextoUsuario";
import type { UnidadNegocioResumen } from "@/application/organizacion/ListarUnidades";
import { ETIQUETA_PERFIL } from "@/components/layout/perfil";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function FormularioPerfilUsuario({ usuario, perfiles, unidades, asignadas, accion }: {
  readonly usuario: UsuarioResumen;
  readonly perfiles: readonly CodigoPerfil[];
  readonly unidades: readonly UnidadNegocioResumen[];
  readonly asignadas: readonly number[];
  readonly accion: (estado: { error?: string }, datos: FormData) => Promise<{ error?: string }>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [perfil, setPerfil] = useState<string>(usuario.perfil);
  const [seleccion, setSeleccion] = useState(asignadas);
  return (
    <section id="editar-perfil" className="max-w-xl scroll-mt-20 space-y-4 rounded-lg border bg-surface p-5">
      <h2 id="titulo-editar-perfil" className="text-xl font-semibold">Editar perfil de {usuario.nombre}</h2>
      <form action={guardar} aria-labelledby="titulo-editar-perfil" className="space-y-4">
        <input type="hidden" name="usuario" value={usuario.id} />
        <fieldset disabled={pendiente} className="space-y-4">
          <legend className="sr-only">Perfil y alcance</legend>
          <Label htmlFor="editar-codigo-perfil">Perfil</Label>
          <select id="editar-codigo-perfil" name="perfil" value={perfil} onChange={(event) => setPerfil(event.target.value)}
            className="min-h-12 w-full rounded-sm border border-border-control bg-surface px-3" required>
            {perfiles.map((codigo) => <option key={codigo} value={codigo}>{ETIQUETA_PERFIL[codigo]}</option>)}
          </select>
          {perfil === "JEFE_UNIDAD" && (
            <fieldset>
              <legend className="text-sm font-medium">Unidades de negocio (al menos una)</legend>
              {unidades.map(({ id, codigo, nombre }) => (
                <label key={id} className="flex min-h-12 items-center gap-3 text-sm">
                  <input type="checkbox" name="unidad" value={id} checked={seleccion.includes(id)}
                    onChange={({ target }) => setSeleccion((actual) => target.checked
                      ? [...actual, id] : actual.filter((unidad) => unidad !== id))} />
                  {codigo} · {nombre}
                </label>
              ))}
            </fieldset>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" disabled={pendiente} className="min-h-12">{pendiente ? "Guardando…" : "Guardar cambios"}</Button>
            <Link href="/administracion/usuarios" className="text-purple underline">Cancelar</Link>
          </div>
        </fieldset>
        {estado.error && <Alerta>{estado.error}</Alerta>}
      </form>
    </section>
  );
}
