"use client";

import { useActionState } from "react";
import type {
  CasoPagoDiaEspecial,
  PorcentajeDiaEspecialVista,
} from "@/application/liquidacion/PagoDiasEspeciales";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * TK-103 · UC-101 (RN-LIQ-51): porcentajes de pago de días especiales por
 * caso y vigencia. Cada caso muestra su porcentaje vigente y su historial; el
 * formulario agrega una nueva vigencia (porcentaje en %, vigente desde
 * DD/MM/AAAA y motivo). Los valores iniciales deben validarlos el contador.
 */
export interface EstadoPorcentajeDiaEspecial {
  readonly error?: string;
  readonly guardado?: boolean;
  readonly errores?: { readonly [campo: string]: string };
}

const NOMBRE_POR_CASO: Readonly<Record<CasoPagoDiaEspecial, string>> = {
  FERIADO_TRABAJADO: "Feriado trabajado (adicional)",
  FERIADO_NO_TRABAJADO: "Feriado no trabajado (modalidad horaria)",
  NO_LABORABLE_TRABAJADO: "Día no laborable trabajado (adicional)",
  NO_LABORABLE_NO_TRABAJADO: "Día no laborable no trabajado con pago",
};

const CASOS: readonly CasoPagoDiaEspecial[] = [
  "FERIADO_TRABAJADO",
  "FERIADO_NO_TRABAJADO",
  "NO_LABORABLE_TRABAJADO",
  "NO_LABORABLE_NO_TRABAJADO",
];

const formatoPorcentaje = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });
const porcentajeDe = (milesimas: number) => `${formatoPorcentaje.format(milesimas / 1000)} %`;
const fechaCorta = (iso: string) => iso.split("-").reverse().join("/");

const claseSelect =
  "min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm";

export function PorcentajesDiasEspeciales({ porcentajes, accion }: {
  readonly porcentajes: readonly PorcentajeDiaEspecialVista[];
  readonly accion: (
    estado: EstadoPorcentajeDiaEspecial,
    form: FormData,
  ) => Promise<EstadoPorcentajeDiaEspecial>;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const errores = estado.errores ?? {};

  return (
    <div className="space-y-4">
      <Alerta>
        Los valores iniciales (art. 166 y 167 LCT) deben ser validados por el contador
        antes del primer cierre con días especiales.
      </Alerta>

      <ul aria-label="Porcentajes de pago de días especiales" className="divide-y rounded-lg border border-border bg-surface shadow-card">
        {CASOS.map((caso) => {
          const filas = porcentajes.filter((p) => p.caso === caso);
          const vigente = filas.find((p) => p.vigenteHasta === null) ?? null;
          const historial = filas
            .filter((p) => p.vigenteHasta !== null)
            .sort((a, b) => b.vigenteDesde.localeCompare(a.vigenteDesde));
          return (
            <li key={caso} className="space-y-1 p-4 text-sm">
              <p className="font-medium text-text">{NOMBRE_POR_CASO[caso]}</p>
              {vigente ? (
                <p className="text-text-2">
                  Vigente: {porcentajeDe(vigente.milesimas)} · desde {fechaCorta(vigente.vigenteDesde)}
                  {vigente.motivo ? ` · ${vigente.motivo}` : ""}
                </p>
              ) : (
                <p className="text-text-2">Sin porcentaje vigente cargado.</p>
              )}
              {historial.length > 0 && (
                <ul className="text-text-2">
                  {historial.map((fila) => (
                    <li key={`${fila.vigenteDesde}-${fila.milesimas}`}>
                      Historial: {porcentajeDe(fila.milesimas)} · desde {fechaCorta(fila.vigenteDesde)}
                      {fila.vigenteHasta ? ` hasta ${fechaCorta(fila.vigenteHasta)}` : ""}
                      {fila.motivo ? ` · ${fila.motivo}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      <form action={guardar} aria-labelledby="titulo-nuevo-porcentaje-dia-especial"
        className="max-w-3xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
        <h3 id="titulo-nuevo-porcentaje-dia-especial" className="font-semibold">
          Nueva vigencia
        </h3>
        <fieldset disabled={pendiente} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="porcentaje-caso">Caso</Label>
              <select id="porcentaje-caso" name="caso" required defaultValue="FERIADO_TRABAJADO"
                aria-invalid={Boolean(errores.caso)} className={claseSelect}>
                {CASOS.map((caso) => (
                  <option key={caso} value={caso}>{NOMBRE_POR_CASO[caso]}</option>
                ))}
              </select>
              {errores.caso && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.caso}</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="porcentaje-valor">Porcentaje (%)</Label>
              <Input id="porcentaje-valor" name="porcentaje" type="text" inputMode="decimal" required
                placeholder="100" aria-invalid={Boolean(errores.porcentaje)}
                aria-describedby="porcentaje-valor-ayuda" className="min-h-11" />
              <p id="porcentaje-valor-ayuda" className="text-sm text-text-2">
                Entre 0 y 200 %, con hasta tres decimales (por ejemplo 100 o 12,5).
              </p>
              {errores.porcentaje && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.porcentaje}</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="porcentaje-vigencia">Vigente desde</Label>
              <Input id="porcentaje-vigencia" name="vigencia" type="text" required inputMode="numeric"
                autoComplete="off" placeholder="DD/MM/AAAA" pattern="\d{2}/\d{2}/\d{4}"
                aria-invalid={Boolean(errores.vigencia)}
                aria-describedby="porcentaje-vigencia-ayuda" className="min-h-11" />
              <p id="porcentaje-vigencia-ayuda" className="text-sm text-text-2">
                Ingresá la fecha como DD/MM/AAAA.
              </p>
              {errores.vigencia && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.vigencia}</p>}
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="porcentaje-motivo">Motivo</Label>
            <Input id="porcentaje-motivo" name="motivo" required
              aria-invalid={Boolean(errores.motivo)} className="min-h-11" />
            {errores.motivo && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.motivo}</p>}
          </div>
          <Button type="submit" disabled={pendiente} className="min-h-11">
            {pendiente ? "Guardando…" : "Guardar porcentaje"}
          </Button>
        </fieldset>
        {estado.error && <Alerta>{estado.error}</Alerta>}
        {estado.guardado && (
          <p role="status" className="text-sm text-text-2">
            Porcentaje guardado: la vigencia anterior quedó en el historial.
          </p>
        )}
      </form>
    </div>
  );
}
