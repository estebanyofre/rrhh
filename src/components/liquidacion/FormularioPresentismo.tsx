"use client";

import { useActionState, useState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MonthPicker } from "@/components/ui/MonthPicker";
import { Label } from "@/components/ui/label";

export interface EstadoPresentismo {
  readonly error?: string;
  readonly guardado?: boolean;
  readonly errores?: { readonly [campo: string]: string };
}

const moneda = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });

function parsearMonto(texto: string): number | null {
  const partes = /^\d{1,13}(?:[.,]\d{1,2})?$/.exec(texto.replace(/\s/g, "").replace(",", "."));
  return partes ? Math.round(Number(partes[0]) * 100) : null;
}

function parsearTasa(texto: string): number | null {
  const partes = /^(\d{1,3})(?:\.(\d{1,3}))?$/.exec(texto.replace(",", ".").trim());
  return partes ? Number(partes[1]) * 1000 + Number((partes[2] ?? "").padEnd(3, "0")) : null;
}

/**
 * UC-45 · RN-LIQ-38 y TK-67: configuración por categoría y vigencia, con el
 * ejemplo de cálculo visible antes de guardar. Las vigencias nuevas usan el
 * criterio confirmado: efecto (pérdida total o prorrateo) y unidad de
 * prorrateo (días u horas). En el detalle de una categoría la categoría ya
 * viene fija (`categoriaFija`); en Conceptos se elige del listado.
 */
export function FormularioPresentismo({ categorias, categoriaFija, accion }: {
  readonly categorias?: readonly { readonly id: string; readonly nombre: string }[];
  readonly categoriaFija?: { readonly id: string; readonly nombre: string };
  readonly accion: (estado: EstadoPresentismo, form: FormData) => Promise<EstadoPresentismo>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const errores = estado.errores ?? {};
  const [forma, setForma] = useState("FIJO");
  const [efecto, setEfecto] = useState("PERDIDA_TOTAL");
  const [valor, setValor] = useState("");
  const [referencia, setReferencia] = useState("100000");
  const referenciaCentavos = parsearMonto(referencia);
  const ejemplo = forma === "FIJO"
    ? parsearMonto(valor)
    : (() => {
        const tasa = parsearTasa(valor);
        return tasa !== null && referenciaCentavos !== null
          ? Math.round((referenciaCentavos * tasa) / 100000)
          : null;
      })();

  return (
    <form action={guardar} className="max-w-3xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <input type="hidden" name="criterio" value="CONFIRMADO" />
      <div className="grid gap-4 sm:grid-cols-2">
        {categoriaFija ? (
          <>
            <input type="hidden" name="categoriaId" value={categoriaFija.id} />
            <div className="space-y-1">
              <Label htmlFor="presentismo-categoria">Categoría</Label>
              <Input id="presentismo-categoria" value={categoriaFija.nombre} readOnly className="min-h-11" />
            </div>
          </>
        ) : (
          <div className="space-y-1">
            <Label htmlFor="presentismo-categoria">Categoría</Label>
            <select id="presentismo-categoria" name="categoriaId" required defaultValue=""
              aria-invalid={Boolean(errores.categoria)}
              className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
              <option value="" disabled>Elegí una categoría</option>
              {(categorias ?? []).map((categoria) => (
                <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>
              ))}
            </select>
            {errores.categoria && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.categoria}</p>}
          </div>
        )}
        <div className="space-y-1">
          <Label htmlFor="presentismo-vigencia">Rige desde (mes)</Label>
          <MonthPicker id="presentismo-vigencia" name="vigencia" required
            aria-invalid={Boolean(errores.vigencia)} className="min-h-11" />
          {errores.vigencia && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.vigencia}</p>}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="presentismo-forma">Forma</Label>
          <select id="presentismo-forma" name="forma" required value={forma}
            onChange={(evento) => setForma(evento.target.value)}
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="FIJO">Monto fijo</option>
            <option value="PORCENTAJE">Porcentaje</option>
          </select>
          {errores.forma && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.forma}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="presentismo-base">Base (si es porcentaje)</Label>
          <select id="presentismo-base" name="base" required defaultValue="SALARIO_BASICO"
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="SALARIO_BASICO">Salario básico</option>
            <option value="BRUTO_SIN_FALTAS">Bruto sin faltas</option>
          </select>
          {errores.base && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.base}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="presentismo-valor">{forma === "FIJO" ? "Monto fijo ($)" : "Porcentaje (%)"}</Label>
          <Input id="presentismo-valor" name="valor" type="text" inputMode="decimal" required
            value={valor} onChange={(evento) => setValor(evento.target.value)}
            aria-invalid={Boolean(errores.valor)} placeholder={forma === "FIJO" ? "1000,00" : "5"}
            className="min-h-11" />
          {errores.valor && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.valor}</p>}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="presentismo-efecto">Ante faltas injustificadas</Label>
          <select id="presentismo-efecto" name="efecto" required value={efecto}
            onChange={(evento) => setEfecto(evento.target.value)}
            aria-invalid={Boolean(errores.efecto)}
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="PERDIDA_TOTAL">Pérdida total</option>
            <option value="PRORRATEO">Prorrateo</option>
          </select>
          {errores.efecto && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.efecto}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="presentismo-prorrateo">Prorrateo por</Label>
          <select id="presentismo-prorrateo" name="prorrateoPor" required defaultValue="DIAS"
            aria-invalid={Boolean(errores.prorrateoPor)}
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="DIAS">Días</option>
            <option value="HORAS">Horas</option>
          </select>
          {errores.prorrateoPor && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.prorrateoPor}</p>}
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="presentismo-ejemplo">Ejemplo con una base de ($)</Label>
        <Input id="presentismo-ejemplo" type="text" inputMode="decimal" value={referencia}
          onChange={(evento) => setReferencia(evento.target.value)} className="min-h-11 max-w-xs" />
        <p role="status" className="text-sm text-text-2">
          {ejemplo === null
            ? "Completá el valor para ver cuánto saldría en el ejemplo."
            : `Ejemplo: con esa base, el presentismo del período completo sería ${moneda.format(ejemplo / 100)} (antes de la reducción por faltas computables).`}
        </p>
      </div>
      <p className="text-sm text-text-2">
        Una falta injustificada computa según el efecto elegido; la justificada no reduce y la pendiente
        genera revisión manual en el borrador. Las tardanzas y salidas anticipadas confirmadas solo cuentan
        en el prorrateo por horas. En el borrador se aplica la reducción o se paga el premio íntegro.
      </p>
      <Button type="submit" disabled={pendiente} className="min-h-11">
        {pendiente ? "Guardando…" : "Guardar configuración"}
      </Button>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      {estado.guardado && (
        <p role="status" className="text-sm text-text-2">
          La configuración quedó guardada. Las propuestas aparecen en el borrador de cada período.
        </p>
      )}
    </form>
  );
}
