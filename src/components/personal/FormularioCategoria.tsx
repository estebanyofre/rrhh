"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoAltaCategoria {
  readonly datos?: Record<"codigo" | "nombre" | "modalidad" | "importe" | "vigenteDesde", string>;
  readonly error?: string;
  readonly creada?: boolean;
}

const campos = [
  { nombre: "codigo", etiqueta: "Código", tipo: "text" },
  { nombre: "nombre", etiqueta: "Nombre", tipo: "text" },
  { nombre: "importe", etiqueta: "Importe inicial en pesos", tipo: "text" },
  { nombre: "vigenteDesde", etiqueta: "Vigente desde (primer día del mes)", tipo: "date" },
] as const;

export function FormularioCategoria({ accion }: {
  readonly accion: (estado: EstadoAltaCategoria, datos: FormData) => Promise<EstadoAltaCategoria>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  return (
    <form action={guardar} aria-label="Nueva categoría"
      className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="sr-only">Categoría y primer precio</legend>
        {campos.map(({ nombre, etiqueta, tipo }) => (
          <div key={nombre} className="space-y-1">
            <Label htmlFor={`categoria-${nombre}`}>{etiqueta}</Label>
            <Input id={`categoria-${nombre}`} name={nombre} type={tipo} required
              defaultValue={estado.datos?.[nombre]} inputMode={nombre === "importe" ? "decimal" : undefined}
              className="min-h-12 text-base" />
          </div>
        ))}
        <fieldset>
          <legend className="text-sm font-medium">Modalidad</legend>
          {(["MENSUAL", "HORARIA"] as const).map((modalidad) => (
            <label key={modalidad} className="flex min-h-12 items-center gap-3">
              <input type="radio" name="modalidad" value={modalidad} required
                defaultChecked={estado.datos?.modalidad === modalidad} />
              {modalidad === "MENSUAL" ? "Mensual" : "Por hora"}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pendiente} className="min-h-12">{pendiente ? "Guardando…" : "Guardar"}</Button>
          <Link href="/personal/categorias" className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Cancelar
          </Link>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <p role="status" className="text-sm text-green">{estado.creada ? "Categoría creada." : ""}</p>
    </form>
  );
}
