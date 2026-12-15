"use client";

import { useActionState, useState } from "react";
import type { ArticuloVista, DepositoVista } from "@/application/entregas/ConsultarEntregas";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoStock {
  readonly error?: string;
  readonly guardado?: boolean;
}

const selectClase = "min-h-11 w-full rounded-md border bg-surface px-3";

/** Ingreso, ajuste con motivo o traslado entre depósitos (UC-48). */
export function FormularioStock({ accion, depositos, articulos, fechaHoy }: {
  readonly accion: (estado: EstadoStock, datos: FormData) => Promise<EstadoStock>;
  readonly depositos: readonly DepositoVista[];
  readonly articulos: readonly ArticuloVista[];
  readonly fechaHoy: string;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [tipo, setTipo] = useState("INGRESO");
  const [articuloId, setArticuloId] = useState(() => String(articulos.find((a) => a.seguimiento === "CANTIDAD")?.id ?? ""));
  const articulo = articulos.find((a) => String(a.id) === articuloId);
  const esTraslado = tipo === "TRASLADO";

  return (
    <form action={guardar} className="space-y-4 rounded-lg border bg-surface p-5" aria-label="Movimiento de stock">
      <h2 className="font-semibold">Movimiento de stock</h2>
      {estado.error && <Alerta><strong>No se pudo guardar:</strong> {estado.error}</Alerta>}
      {estado.guardado && <Alerta><strong>Movimiento registrado:</strong> Las existencias se actualizaron.</Alerta>}
      <fieldset disabled={pendiente} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="stock-tipo">Tipo</Label>
          <select id="stock-tipo" name="tipo" required value={tipo} onChange={(e) => setTipo(e.target.value)} className={selectClase}>
            <option value="INGRESO">Ingreso de stock</option>
            <option value="AJUSTE">Ajuste (con motivo)</option>
            <option value="TRASLADO">Traslado entre depósitos</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="stock-fecha">Fecha</Label>
          <DatePicker id="stock-fecha" name="fecha" required defaultValue={fechaHoy} className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="stock-articulo">Artículo por cantidad</Label>
          <select id="stock-articulo" name="articuloId" required value={articuloId} onChange={(e) => setArticuloId(e.target.value)} className={selectClase}>
            {articulos.filter((a) => a.seguimiento === "CANTIDAD").map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </div>
        {articulo && articulo.variantes.length > 0 && (
          <div className="space-y-1">
            <Label htmlFor="stock-variante">Talle o número</Label>
            <select id="stock-variante" name="varianteId" required className={selectClase}>
              <option value="">Elegir…</option>
              {articulo.variantes.map((v) => <option key={v.id} value={v.id}>{v.codigo}</option>)}
            </select>
          </div>
        )}
        <div className="space-y-1">
          <Label htmlFor="stock-origen">{esTraslado ? "Depósito origen" : "Depósito"}</Label>
          <select id="stock-origen" name={esTraslado ? "origenId" : "depositoId"} required className={selectClase}>
            {depositos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </div>
        {esTraslado && (
          <div className="space-y-1">
            <Label htmlFor="stock-destino">Depósito destino</Label>
            <select id="stock-destino" name="destinoId" required className={selectClase}>
              {depositos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </div>
        )}
        <div className="space-y-1">
          <Label htmlFor="stock-cantidad">{tipo === "AJUSTE" ? "Cantidad (+/−)" : "Cantidad"}</Label>
          <Input id="stock-cantidad" name="cantidad" type="number" required defaultValue={1} className="min-h-11" inputMode="numeric" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="stock-motivo">Motivo</Label>
          <Input id="stock-motivo" name="motivo" required={tipo === "AJUSTE"} className="min-h-11" />
        </div>
      </fieldset>
      <Button type="submit" disabled={pendiente}>{pendiente ? "Guardando…" : "Registrar movimiento"}</Button>
    </form>
  );
}
