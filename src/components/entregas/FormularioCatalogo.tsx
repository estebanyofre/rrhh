"use client";

import { useActionState } from "react";
import type { ArticuloVista, DepositoVista } from "@/application/entregas/ConsultarEntregas";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoCatalogo {
  readonly error?: string;
  readonly guardado?: boolean;
}

const selectClase = "min-h-11 w-full rounded-md border bg-surface px-3";

export function FormularioDeposito({ accion, inicial }: {
  readonly accion: (estado: EstadoCatalogo, datos: FormData) => Promise<EstadoCatalogo>;
  readonly inicial?: { readonly codigo: string; readonly nombre: string };
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} className="space-y-3 rounded-lg border bg-surface p-5" aria-label={inicial ? "Modificar depósito" : "Nuevo depósito"}>
      {estado.error && <Alerta><strong>No se pudo guardar:</strong> {estado.error}</Alerta>}
      {estado.guardado && <Alerta><strong>Depósito guardado:</strong> Quedó disponible para cargar stock.</Alerta>}
      <fieldset disabled={pendiente} className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="deposito-codigo">Código</Label>
          <Input id="deposito-codigo" name="codigo" required defaultValue={inicial?.codigo} className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="deposito-nombre">Nombre</Label>
          <Input id="deposito-nombre" name="nombre" required defaultValue={inicial?.nombre} className="min-h-11" />
        </div>
      </fieldset>
      <Button type="submit" disabled={pendiente}>{pendiente ? "Guardando…" : inicial ? "Guardar cambios" : "Crear depósito"}</Button>
    </form>
  );
}

export function FormularioArticulo({ accion, inicial }: {
  readonly accion: (estado: EstadoCatalogo, datos: FormData) => Promise<EstadoCatalogo>;
  readonly inicial?: ArticuloVista;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} className="space-y-3 rounded-lg border bg-surface p-5" aria-label={inicial ? "Modificar artículo" : "Nuevo artículo"}>
      {estado.error && <Alerta><strong>No se pudo guardar:</strong> {estado.error}</Alerta>}
      {estado.guardado && <Alerta><strong>Artículo guardado:</strong> El catálogo quedó actualizado sin tocar entregas anteriores.</Alerta>}
      <fieldset disabled={pendiente} className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="articulo-codigo">Código interno</Label>
          <Input id="articulo-codigo" name="codigo" required defaultValue={inicial?.codigo} readOnly={Boolean(inicial)} className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="articulo-nombre">Nombre</Label>
          <Input id="articulo-nombre" name="nombre" required defaultValue={inicial?.nombre} className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="articulo-unidad">Unidad de medida</Label>
          <select id="articulo-unidad" name="unidadMedida" required defaultValue={inicial?.unidadMedida ?? "UNIDADES"} className={selectClase}>
            <option value="UNIDADES">Unidades</option>
            <option value="PARES">Pares (calzado)</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="articulo-seguimiento">Seguimiento</Label>
          <select id="articulo-seguimiento" name="seguimiento" required defaultValue={inicial?.seguimiento ?? "CANTIDAD"} className={selectClase}>
            <option value="CANTIDAD">Por cantidad</option>
            <option value="UNIDAD">Por unidad identificada</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="articulo-plazo">Renovación cada (meses, vacío = sin plazo)</Label>
          <Input id="articulo-plazo" name="renovacionMeses" type="number" min={1} max={120} defaultValue={inicial?.renovacionMeses ?? ""} className="min-h-11" inputMode="numeric" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="articulo-variantes">Variantes separadas por coma</Label>
          <Input id="articulo-variantes" name="variantes" placeholder="M, L, XL o 41, 42" defaultValue={inicial?.variantes.map((v) => v.codigo).join(", ")} className="min-h-11" />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="requiereDevolucion" defaultChecked={inicial?.requiereDevolucion} className="size-5" />
          Requiere devolución
        </label>
      </fieldset>
      <Button type="submit" disabled={pendiente}>{pendiente ? "Guardando…" : inicial ? "Guardar cambios" : "Guardar artículo"}</Button>
    </form>
  );
}

export function FormularioEquipo({ accion, articulos, depositos }: {
  readonly accion: (estado: EstadoCatalogo, datos: FormData) => Promise<EstadoCatalogo>;
  readonly articulos: readonly ArticuloVista[];
  readonly depositos: readonly DepositoVista[];
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const campos = [
    ["marca", "Marca"], ["modelo", "Modelo"], ["serie", "Serie"], ["imei", "IMEI"],
    ["patente", "Patente"], ["chasis", "Chasis"],
  ] as const;
  return (
    <form action={guardar} className="space-y-3 rounded-lg border bg-surface p-5" aria-label="Registrar equipo">
      <h2 className="font-semibold">Registrar equipo identificado</h2>
      {estado.error && <Alerta><strong>No se pudo registrar:</strong> {estado.error}</Alerta>}
      {estado.guardado && <Alerta><strong>Equipo registrado:</strong> Quedó disponible en el depósito elegido.</Alerta>}
      <fieldset disabled={pendiente} className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="equipo-articulo">Artículo</Label>
          <select id="equipo-articulo" name="articuloId" required className={selectClase}>
            {articulos.filter((a) => a.seguimiento === "UNIDAD").map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="equipo-deposito">Depósito</Label>
          <select id="equipo-deposito" name="depositoId" required className={selectClase}>
            {depositos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="equipo-codigo">Código interno único</Label>
          <Input id="equipo-codigo" name="codigoInterno" required className="min-h-11" />
        </div>
        {campos.map(([nombre, etiqueta]) => (
          <div key={nombre} className="space-y-1">
            <Label htmlFor={`equipo-${nombre}`}>{etiqueta}</Label>
            <Input id={`equipo-${nombre}`} name={nombre} className="min-h-11" />
          </div>
        ))}
      </fieldset>
      <Button type="submit" disabled={pendiente}>{pendiente ? "Guardando…" : "Registrar equipo"}</Button>
    </form>
  );
}
