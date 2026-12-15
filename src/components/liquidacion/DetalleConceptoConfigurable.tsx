"use client";

import { useActionState, useState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MonthPicker } from "@/components/ui/MonthPicker";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";
import type { EstadoConcepto, EstadoAsignacion } from "./FormularioConcepto";

const ETIQUETA_ETAPA: Record<string, string> = { BRUTO: "Bruto", NETO: "Neto" };
const ETIQUETA_BASE: Record<string, string> = {
  BRUTO_SIN_FALTAS: "Bruto sin faltas", BRUTO_CON_FALTAS: "Bruto con faltas", SALARIO_BASICO: "Salario básico",
};
const ETIQUETA_FORMA: Record<string, string> = { FIJO: "Fijo", PORCENTAJE: "Porcentaje" };
/** La tasa viene en milésimas de punto porcentual (11 % es 11000). */
const porcentaje = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });
const fecha = (valor: string) => valor.split("-").reverse().join("/");

/** UC-28 · M4.1: nueva vigencia de etapa y asignación por empleado o categoría. */
export function DetalleConceptoConfigurable({ concepto, accionVigencia, accionAsignacion, empleados, categorias }: {
  readonly concepto: {
    readonly id: number; readonly codigo: string; readonly nombre: string;
    readonly tipo: string; readonly alcance: string;
    readonly valores: readonly {
      readonly id: number; readonly tasa: number; readonly etapa: string | null;
      readonly base: string | null; readonly forma: string | null;
      readonly montoCentavos: number | null; readonly ordenAplicacion: number | null;
      readonly vigenteDesde: string; readonly vigenteHasta: string | null;
    }[];
    readonly asignaciones: readonly {
      readonly id: number; readonly empleadoNombre: string | null; readonly categoriaNombre: string | null;
      readonly vigenteDesde: string; readonly vigenteHasta: string | null;
    }[];
  };
  readonly accionVigencia: (estado: EstadoConcepto, form: FormData) => Promise<EstadoConcepto>;
  readonly accionAsignacion: (estado: EstadoAsignacion, form: FormData) => Promise<EstadoAsignacion>;
  readonly empleados: readonly { readonly id: number; readonly nombre: string; readonly legajo: string }[];
  readonly categorias: readonly { readonly id: string; readonly nombre: string }[];
}) {
  const [estadoVigencia, cargarVigencia, pendienteVigencia] = useActionState(accionVigencia, {});
  const errores = (estadoVigencia.errores ?? {}) as { [campo: string]: string };
  const [estadoAsignacion, asignar, pendienteAsignacion] = useActionState(accionAsignacion, {});
  const [alcance, setAlcance] = useState("EMPLEADO");

  return (
    <div className="space-y-6">
      <section aria-labelledby="titulo-vigencias" className="space-y-3">
        <h2 id="titulo-vigencias" className="text-lg font-semibold">Vigencias</h2>
        <ul className="divide-y rounded-lg border border-border bg-surface shadow-card">
          {concepto.valores.map((vigencia) => (
            <li key={vigencia.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <span className="font-medium text-text">
                {vigencia.vigenteHasta === null ? "Vigente" : "Histórica"} · del {fecha(vigencia.vigenteDesde)}
                {vigencia.vigenteHasta === null ? " en adelante" : ` al ${fecha(vigencia.vigenteHasta)}`}
              </span>
              <span className="text-text-2">
                {vigencia.forma === "FIJO"
                  ? `Monto fijo: ${(vigencia.montoCentavos ?? 0) / 100}`
                  : `Porcentaje: ${porcentaje.format(vigencia.tasa / 1000)} %`}
                {vigencia.etapa === null ? "" : ` · etapa ${ETIQUETA_ETAPA[vigencia.etapa] ?? vigencia.etapa}`}
                {vigencia.base === null ? "" : ` · base ${ETIQUETA_BASE[vigencia.base] ?? vigencia.base}`}
                {vigencia.ordenAplicacion === null ? "" : ` · orden ${vigencia.ordenAplicacion}`}
              </span>
            </li>
          ))}
          {concepto.valores.length === 0 && (
            <li className="p-4 text-sm text-text-2">Todavía no tiene valores cargados.</li>
          )}
        </ul>
        <form action={cargarVigencia} className="max-w-3xl space-y-3 rounded-lg border border-border bg-surface p-5 shadow-card">
          <input type="hidden" name="conceptoId" value={concepto.id} />
          <p className="text-sm text-text-2">
            Nueva tasa: cierra la vigencia anterior el día previo y congela su historial.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="vigencia-etapa">Etapa</Label>
              <select id="vigencia-etapa" name="etapa" required defaultValue="BRUTO"
                className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
                <option value="BRUTO">Bruto</option>
                <option value="NETO">Neto</option>
              </select>
              {errores.etapa && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.etapa}</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="vigencia-base">Base</Label>
              <select id="vigencia-base" name="base" required defaultValue="BRUTO_SIN_FALTAS"
                className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
                <option value="BRUTO_SIN_FALTAS">Bruto sin faltas</option>
                <option value="BRUTO_CON_FALTAS">Bruto con faltas</option>
                <option value="SALARIO_BASICO">Salario básico</option>
              </select>
              {errores.base && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.base}</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="vigencia-forma">Forma</Label>
              <select id="vigencia-forma" name="forma" required defaultValue="PORCENTAJE"
                className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
                <option value="PORCENTAJE">Porcentaje</option>
                <option value="FIJO">Monto fijo</option>
              </select>
              {errores.forma && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.forma}</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="vigencia-valor">Valor</Label>
              <Input id="vigencia-valor" name="valor" type="text" inputMode="decimal" required className="min-h-11" />
              {errores.valor && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.valor}</p>}
            </div>
          </div>
          <div className="max-w-xs space-y-1">
            <Label htmlFor="vigencia-mes">Rige desde (mes)</Label>
            <MonthPicker id="vigencia-mes" name="vigencia" required className="min-h-11" />
            {errores.vigencia && <p role="alert" className="text-xs font-medium text-coral-strong">{errores.vigencia}</p>}
          </div>
          <Button type="submit" disabled={pendienteVigencia} className="min-h-11">
            {pendienteVigencia ? "Guardando…" : "Nueva tasa"}
          </Button>
          {estadoVigencia.error && <Alerta>{estadoVigencia.error}</Alerta>}
          {estadoVigencia.guardado && (
            <p role="status" className="text-sm text-text-2">La nueva vigencia quedó cargada.</p>
          )}
          {estadoVigencia.retroactiva && (
            <p role="status" className="text-sm text-amber-800 dark:text-amber-200">
              La vigencia rige antes que la planilla pagada más reciente: revisá antes de liquidar períodos pasados.
            </p>
          )}
        </form>
      </section>

      <section aria-labelledby="titulo-asignaciones" className="space-y-3">
        <h2 id="titulo-asignaciones" className="text-lg font-semibold">Asignaciones</h2>
        <p className="text-sm text-text-2">
          El concepto solo se aplica a quien tenga una asignación vigente. El alta en el catálogo no aplica sola.
        </p>
        <ul className="divide-y rounded-lg border border-border bg-surface shadow-card">
          {concepto.asignaciones.map((asignacion) => (
            <li key={asignacion.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <span className="font-medium text-text">
                {asignacion.empleadoNombre ?? asignacion.categoriaNombre ?? "—"}
              </span>
              <span className="text-text-2">
                del {fecha(asignacion.vigenteDesde)}
                {asignacion.vigenteHasta === null ? " en adelante" : ` al ${fecha(asignacion.vigenteHasta)}`}
              </span>
            </li>
          ))}
          {concepto.asignaciones.length === 0 && (
            <li className="p-4 text-sm text-text-2">Sin asignaciones: todavía no aplica a nadie.</li>
          )}
        </ul>
        <form action={asignar} className="max-w-3xl space-y-3 rounded-lg border border-border bg-surface p-5 shadow-card">
          <input type="hidden" name="conceptoId" value={concepto.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="asignacion-alcance">Asignar por</Label>
              <select id="asignacion-alcance" name="alcance" required value={alcance}
                onChange={(evento) => setAlcance(evento.target.value)}
                className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
                <option value="EMPLEADO">Empleado</option>
                <option value="CATEGORIA">Categoría</option>
              </select>
            </div>
            {alcance === "EMPLEADO" ? (
              <div className="space-y-1">
                <Label htmlFor="asignacion-empleado">Empleado</Label>
                <select id="asignacion-empleado" name="empleadoId" required
                  className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
                  {empleados.map((empleado) => (
                    <option key={empleado.id} value={empleado.id}>{empleado.nombre} · legajo {empleado.legajo}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <Label htmlFor="asignacion-categoria">Categoría</Label>
                <select id="asignacion-categoria" name="categoriaId" required
                  className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
                  {categorias.map((categoria) => (
                    <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="asignacion-desde">Rige desde</Label>
              <DatePicker id="asignacion-desde" name="vigenciaDesde" required className="min-h-11" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="asignacion-hasta">Rige hasta (opcional)</Label>
              <DatePicker id="asignacion-hasta" name="vigenciaHasta" className="min-h-11" />
            </div>
          </div>
          <Button type="submit" disabled={pendienteAsignacion} className="min-h-11">
            {pendienteAsignacion ? "Asignando…" : "Asignar concepto"}
          </Button>
          {estadoAsignacion.error && <Alerta>{estadoAsignacion.error}</Alerta>}
          {estadoAsignacion.asignado && (
            <p role="status" className="text-sm text-text-2">La asignación quedó registrada.</p>
          )}
        </form>
      </section>
    </div>
  );
}
