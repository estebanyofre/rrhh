"use client";

import { useActionState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MonthPicker } from "@/components/ui/MonthPicker";
import { Label } from "@/components/ui/label";

export interface EstadoConcepto {
  readonly error?: string;
  readonly guardado?: boolean;
  /** Fecha del último período pagado si la nueva vigencia rige antes (RN-LIQ-05). */
  readonly retroactiva?: string | boolean | null;
  /** Errores de validación por campo (UC-28 · M4.1, docs/05). */
  readonly errores?: readonly string[] | { readonly [campo: string]: string };
}

export interface EstadoAsignacion {
  readonly error?: string;
  readonly asignado?: boolean;
}

const ETAPAS = [
  { valor: "BRUTO", etiqueta: "Bruto (antes de aportes y contribuciones)" },
  { valor: "NETO", etiqueta: "Neto (después, ajusta el neto a pagar)" },
];
const BASES = [
  { valor: "BRUTO_SIN_FALTAS", etiqueta: "Remuneración bruta sin faltas" },
  { valor: "BRUTO_CON_FALTAS", etiqueta: "Remuneración bruta con faltas" },
  { valor: "SALARIO_BASICO", etiqueta: "Salario básico" },
];
const TIPOS = [
  { valor: "BONIFICACION", etiqueta: "Bonificación (suma)" },
  { valor: "DESCUENTO", etiqueta: "Descuento (resta)" },
  { valor: "APORTE", etiqueta: "Aporte del empleado" },
  { valor: "CONTRIBUCION", etiqueta: "Contribución patronal" },
];

export interface ErroresConcepto {
  readonly [campo: string]: string;
}

function ErrorCampo({ errores, campo }: { readonly errores: ErroresConcepto; readonly campo: string }) {
  const mensaje = errores[campo];
  if (!mensaje) return null;
  return <p role="alert" className="text-xs font-medium text-coral-strong">{mensaje}</p>;
}

/** UC-28 · M4.1: alta con validación y errores junto a cada campo. */
export function FormularioConcepto({ accion, empleadoInicial }: {
  readonly accion: (estado: EstadoConcepto, form: FormData) => Promise<EstadoConcepto>;
  /** Legajo sugerido cuando se abrió desde un empleado (asignación posterior). */
  readonly empleadoInicial?: number | null;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const errores = (estado.errores ?? {}) as ErroresConcepto;
  return (
    <form action={guardar} className="max-w-3xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="concepto-codigo">Código único</Label>
          <Input id="concepto-codigo" name="codigo" type="text" required maxLength={40}
            aria-invalid={Boolean(errores.codigo)} className="min-h-11" />
          <ErrorCampo errores={errores} campo="codigo" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="concepto-nombre">Nombre (aparece en el recibo)</Label>
          <Input id="concepto-nombre" name="nombre" type="text" required maxLength={60}
            aria-invalid={Boolean(errores.nombre)} className="min-h-11" />
          <ErrorCampo errores={errores} campo="nombre" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="concepto-tipo">Tipo</Label>
          <select id="concepto-tipo" name="tipo" required defaultValue="BONIFICACION"
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
            {TIPOS.map(({ valor, etiqueta }) => <option key={valor} value={valor}>{etiqueta}</option>)}
          </select>
          <ErrorCampo errores={errores} campo="tipo" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="concepto-alcance">Alcance de la asignación</Label>
          <select id="concepto-alcance" name="alcance" required defaultValue={empleadoInicial ? "EMPLEADO" : "CATEGORIA"}
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="EMPLEADO">Por empleado</option>
            <option value="CATEGORIA">Por categoría</option>
          </select>
          <ErrorCampo errores={errores} campo="alcance" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="concepto-orden">Orden de aplicación</Label>
          <Input id="concepto-orden" name="orden" type="number" required min={0} max={999} step={1} defaultValue={10}
            aria-invalid={Boolean(errores.orden)} className="min-h-11" />
          <ErrorCampo errores={errores} campo="orden" />
        </div>
      </div>
      <fieldset className="space-y-3 rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium">Primera vigencia</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="concepto-etapa">Etapa de aplicación</Label>
            <select id="concepto-etapa" name="etapa" required defaultValue="BRUTO"
              className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
              {ETAPAS.map(({ valor, etiqueta }) => <option key={valor} value={valor}>{etiqueta}</option>)}
            </select>
            <ErrorCampo errores={errores} campo="etapa" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="concepto-base">Base del porcentaje</Label>
            <select id="concepto-base" name="base" required defaultValue="BRUTO_SIN_FALTAS"
              className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
              {BASES.map(({ valor, etiqueta }) => <option key={valor} value={valor}>{etiqueta}</option>)}
            </select>
            <ErrorCampo errores={errores} campo="base" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="concepto-forma">Forma</Label>
            <select id="concepto-forma" name="forma" required defaultValue="PORCENTAJE"
              className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
              <option value="PORCENTAJE">Porcentaje (0 a 100)</option>
              <option value="FIJO">Monto fijo</option>
            </select>
            <ErrorCampo errores={errores} campo="forma" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="concepto-valor">Valor</Label>
            <Input id="concepto-valor" name="valor" type="text" inputMode="decimal" required
              aria-invalid={Boolean(errores.valor)} placeholder="10,5 o 5025,25"
              className="min-h-11" />
            <p className="text-xs text-text-2">Porcentaje con hasta tres decimales, o monto fijo con dos.</p>
            <ErrorCampo errores={errores} campo="valor" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="concepto-vigencia">Rige desde (mes)</Label>
            <MonthPicker id="concepto-vigencia" name="vigencia" required
              aria-invalid={Boolean(errores.vigencia)} className="min-h-11" />
            <ErrorCampo errores={errores} campo="vigencia" />
          </div>
        </div>
      </fieldset>
      <p className="rounded-lg border border-border bg-surface-2 p-3 text-xs text-text-2">
        Los aportes y contribuciones conservan su cálculo actual sobre la parte en relación de dependencia:
        su etapa, base y forma se ignoran. Los conceptos configurables son las bonificaciones y los descuentos.
      </p>
      <Button type="submit" disabled={pendiente} className="min-h-11">
        {pendiente ? "Guardando…" : "Crear concepto"}
      </Button>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.guardado && (
        <p role="status" className="text-sm text-text-2">
          El concepto quedó creado. Todavía no aplica a nadie: asignalo por empleado o por categoría.
        </p>
      )}
    </form>
  );
}
