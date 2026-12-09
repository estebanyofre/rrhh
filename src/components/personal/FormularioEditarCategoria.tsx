"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoEdicionCategoria {
  readonly datos?: { nombre: string; importe: string; vigenteDesde: string };
  readonly error?: string;
  readonly guardada?: boolean;
}

export interface DatosInicialesEdicionCategoria {
  readonly nombre: string;
  /** Precio abierto para corregir; `null` si la categoría no tiene uno. */
  readonly precio: { readonly importe: string; readonly vigenteDesde: string } | null;
}

/**
 * Edita el nombre y corrige el precio vigente en el lugar (UC-10, RN-CAT-07).
 * Un nuevo precio con vigencia propia se carga desde el historial (UC-11).
 */
export function FormularioEditarCategoria({ accion, iniciales, cancelarHref = "/personal/categorias" }: {
  readonly accion: (estado: EstadoEdicionCategoria, datos: FormData) => Promise<EstadoEdicionCategoria>;
  readonly iniciales: DatosInicialesEdicionCategoria;
  readonly cancelarHref?: string;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const valor = (campo: "nombre" | "importe" | "vigenteDesde") =>
    estado.datos?.[campo] ?? (campo === "nombre" ? iniciales.nombre : iniciales.precio?.[campo] ?? "");
  return (
    <form action={guardar} aria-label="Editar categoría"
      className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="sr-only">Datos de la categoría y su precio vigente</legend>
        <div className="space-y-1">
          <Label htmlFor="editar-categoria-nombre">Nombre</Label>
          <Input id="editar-categoria-nombre" name="nombre" required
            defaultValue={valor("nombre")} className="min-h-12 text-base" />
        </div>
        {iniciales.precio ? (
          <>
            <div className="space-y-1">
              <Label htmlFor="editar-categoria-importe">Importe en pesos</Label>
              <Input id="editar-categoria-importe" name="importe" inputMode="decimal" required
                defaultValue={valor("importe")} className="min-h-12 text-base" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="editar-categoria-vigente-desde">Vigente desde (primer día del mes)</Label>
              <Input id="editar-categoria-vigente-desde" name="vigenteDesde" type="date" required
                defaultValue={valor("vigenteDesde")} className="min-h-12 text-base" />
              <p className="text-sm text-text-2">
                Esto corrige el precio vigente. Si el importe nuevo debe regir desde otro mes sin pisar
                este precio, cargá un nuevo precio desde el historial.
              </p>
            </div>
          </>
        ) : (
          <p className="text-sm text-text-2">
            Esta categoría no tiene un precio abierto para corregir; solo se puede cambiar el nombre.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pendiente} className="min-h-12">{pendiente ? "Guardando…" : "Guardar"}</Button>
          <Link href={cancelarHref} className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Cancelar
          </Link>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <p role="status" className="text-sm text-green">{estado.guardada ? "Categoría guardada." : ""}</p>
    </form>
  );
}
