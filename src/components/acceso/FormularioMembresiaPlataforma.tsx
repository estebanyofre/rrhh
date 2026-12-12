"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { UsuarioPlataformaResumen } from "@/application/plataforma/UsuariosPlataforma";
import type { UnidadNegocioResumen } from "@/application/organizacion/ListarUnidades";
import { ETIQUETA_PERFIL } from "@/components/layout/perfil";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * UC-62/UC-63 (TK-43): edición propia de una membresía desde plataforma:
 * nombre y apellido (identidad global), perfil y unidades de esa empresa.
 * El correo no se muestra porque no se modifica.
 */
export function FormularioMembresiaPlataforma({ usuario, unidades, asignadas, accion }: {
  readonly usuario: UsuarioPlataformaResumen;
  readonly unidades: readonly UnidadNegocioResumen[];
  readonly asignadas: readonly number[];
  readonly accion: (estado: { error?: string }, datos: FormData) => Promise<{ error?: string }>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [perfil, setPerfil] = useState<string>(usuario.perfil);
  const [seleccion, setSeleccion] = useState<readonly number[]>(asignadas);
  return (
    <form action={guardar} aria-label={`Editar membresía de ${usuario.nombre}`}
      className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <input type="hidden" name="empresaId" value={usuario.empresaId} />
      <input type="hidden" name="usuario" value={usuario.id} />
      <fieldset disabled={pendiente} className="space-y-4">
        <legend className="sr-only">Membresía en {usuario.empresaNombre}</legend>
        <div className="space-y-1">
          <Label htmlFor="plataforma-nombres">Nombres</Label>
          <Input id="plataforma-nombres" name="nombres" required defaultValue={usuario.nombres} className="min-h-12" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="plataforma-apellido">Apellido</Label>
          <Input id="plataforma-apellido" name="apellido" required defaultValue={usuario.apellido} className="min-h-12" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="plataforma-perfil">Perfil en {usuario.empresaNombre}</Label>
          <select id="plataforma-perfil" name="perfil" value={perfil} onChange={(event) => setPerfil(event.target.value)}
            className="min-h-12 w-full rounded-sm border border-border-control bg-surface px-3" required>
            {Object.entries(ETIQUETA_PERFIL).map(([codigo, etiqueta]) => (
              <option key={codigo} value={codigo}>{etiqueta}</option>
            ))}
          </select>
        </div>
        {perfil === "JEFE_UNIDAD" && (
          <fieldset>
            <legend className="text-sm font-medium">Unidades de negocio (al menos una)</legend>
            {unidades.length === 0 ? (
              <p className="text-sm text-text-2">Esa empresa todavía no tiene unidades cargadas.</p>
            ) : unidades.map(({ id, codigo, nombre }) => (
              <label key={id} className="flex min-h-12 items-center gap-3 text-sm">
                <input type="checkbox" name="unidad" value={id} checked={seleccion.includes(id)}
                  onChange={({ target }) => setSeleccion((actual) => target.checked
                    ? [...actual, id] : actual.filter((unidadId) => unidadId !== id))} />
                {codigo} · {nombre}
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pendiente} className="min-h-12">{pendiente ? "Guardando…" : "Guardar"}</Button>
          <Link href="/plataforma/usuarios" className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Cancelar
          </Link>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}
