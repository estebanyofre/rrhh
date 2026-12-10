"use client";

import { useActionState, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Plus } from "lucide-react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoEscala {
  readonly texto?: string;
  readonly error?: string;
  readonly guardada?: boolean;
}

const MAXIMO = 32767;

type Fila = { id: number; hasta: string | null; dias: string };

function enteroEntre(valor: string, minimo: number, maximo: number) {
  return /^\d+$/.test(valor) && Number(valor) >= minimo && Number(valor) <= maximo;
}

function describirFilas(filas: readonly Fila[]) {
  let siguiente: number | null = 0;
  return filas.map((fila) => {
    const desde = siguiente;
    const minimo = desde === null ? 1 : desde + 1;
    const errorHasta = fila.hasta !== null && !enteroEntre(fila.hasta, minimo, MAXIMO - 1)
      ? `Ingresá un entero entre ${minimo} y ${MAXIMO - 1}.`
      : undefined;
    const errorDias = enteroEntre(fila.dias, 1, MAXIMO) ? undefined : `Ingresá entre 1 y ${MAXIMO} días corridos.`;
    siguiente = desde === null || errorHasta || fila.hasta === null ? null : Number(fila.hasta) + 1;
    const rango = desde === null
      ? "Pendiente del tramo anterior"
      : fila.hasta === null
        ? `${desde} años o más`
        : errorHasta ? `Desde ${desde} años` : `${desde} a ${Number(fila.hasta)} años`;
    return { ...fila, desde, rango, errorHasta, errorDias };
  });
}

export function FormularioEscala({ inicial, accion }: {
  readonly inicial: readonly { aniosDesde: number; aniosHasta: number | null; dias: number }[];
  readonly accion: (estado: EstadoEscala, form: FormData) => Promise<EstadoEscala>;
}) {
  const prefijo = useId();
  const [base, guardarBase] = useState<Fila[]>(() => inicial.length
    ? [...inicial].sort((a, b) => a.aniosDesde - b.aniosDesde).map(({ aniosHasta, dias }, id) => ({
      id, hasta: aniosHasta === null ? null : String(aniosHasta), dias: String(dias),
    }))
    : [{ id: 0, hasta: null, dias: "" }]);
  const [filas, setFilas] = useState(base);
  const siguienteId = useRef(base.length);
  const enfocarTope = useRef<number | null>(null);
  const botonAgregar = useRef<HTMLButtonElement>(null);
  const [validar, setValidar] = useState(false);
  const [aviso, setAviso] = useState<EstadoEscala>({});
  const tramos = describirFilas(filas);
  const ultimo = tramos.at(-1);
  const puedeAgregar = ultimo?.desde != null && ultimo.desde + 1 < MAXIMO;
  const primerError = tramos.find((tramo) => tramo.errorHasta || tramo.errorDias);
  const hayCambios = filas.length !== base.length || filas.some(({ hasta, dias }, indice) =>
    hasta !== base[indice]?.hasta || dias !== base[indice]?.dias);

  const [, guardar, pendiente] = useActionState(async (estado: EstadoEscala, form: FormData) => {
    form.set("escala", tramos.map(({ desde, hasta, dias }) =>
      `${desde},${hasta === null ? "" : Number(hasta)},${Number(dias)}`).join("\n"));
    const resultado = await accion(estado, form);
    if (resultado.guardada) {
      guardarBase(filas);
      setValidar(false);
    }
    setAviso(resultado);
    return resultado;
  }, {});

  function actualizar(nuevas: Fila[]) {
    setFilas(nuevas);
    setAviso({});
  }

  function editar(id: number, campo: "hasta" | "dias", valor: string) {
    actualizar(filas.map((fila) => fila.id === id ? { ...fila, [campo]: valor } : fila));
  }

  function agregar() {
    const sinTope = filas.at(-1);
    if (!puedeAgregar || !sinTope) return;
    const id = siguienteId.current++;
    enfocarTope.current = id;
    actualizar([...filas.slice(0, -1), { id, hasta: "", dias: "" }, sinTope]);
  }

  return (
    <form action={guardar} noValidate aria-label="Editar escala de antigüedad"
      className="max-w-4xl space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-6"
      onSubmit={(evento) => {
        if (!primerError) return;
        evento.preventDefault();
        const campo = primerError.errorHasta ? "hasta" : "dias";
        const control = evento.currentTarget.querySelector<HTMLInputElement>(`[name="${campo}-${primerError.id}"]`);
        flushSync(() => {
          setValidar(true);
          setAviso({});
        });
        control?.focus();
      }}>
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="font-semibold">Tramos de antigüedad</legend>
        <p className="text-sm text-text-2">
          Editá el tope inclusive y los días de cada tramo. El siguiente empieza automáticamente un año después.
        </p>
        <ol role="list" className="space-y-2">
          {tramos.map(({ id, hasta, dias, rango, errorHasta, errorDias }, indice) => {
            const topeId = `${prefijo}-hasta-${id}`;
            const diasId = `${prefijo}-dias-${id}`;
            const mostrarErrorHasta = validar && Boolean(errorHasta);
            const mostrarErrorDias = validar && Boolean(errorDias);
            return (
              <li key={id} className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface-2 p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:gap-4">
                <div className="col-span-2 self-center sm:col-span-1">
                  <p className="text-xs font-medium text-text-2">Tramo {indice + 1}</p>
                  <p className="font-semibold">{rango}</p>
                </div>
                <div className="space-y-1">
                  {hasta === null ? (
                    <>
                      <p className="text-[13px] font-medium">Hasta (años)</p>
                      <p className="flex min-h-12 items-center text-sm text-text-2">Sin tope</p>
                    </>
                  ) : (
                    <>
                      <Label htmlFor={topeId}>Hasta (años)<span className="sr-only">, tramo {indice + 1}</span></Label>
                      <Input id={topeId} name={`hasta-${id}`} type="number" inputMode="numeric" required
                        ref={(campo) => {
                          if (campo && enfocarTope.current === id) {
                            enfocarTope.current = null;
                            campo.focus();
                          }
                        }}
                        className="min-h-12 text-base tabular-nums" value={hasta}
                        aria-invalid={mostrarErrorHasta}
                        aria-describedby={mostrarErrorHasta ? `${topeId}-error` : undefined}
                        onChange={(evento) => editar(id, "hasta", evento.target.value)} />
                      {mostrarErrorHasta && <p id={`${topeId}-error`} className="text-xs text-coral-strong">{errorHasta}</p>}
                    </>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor={diasId}>Días corridos<span className="sr-only">, tramo {indice + 1}</span></Label>
                  <Input id={diasId} name={`dias-${id}`} type="number" inputMode="numeric" required
                    className="min-h-12 text-base font-semibold tabular-nums" value={dias}
                    aria-invalid={mostrarErrorDias}
                    aria-describedby={mostrarErrorDias ? `${diasId}-error` : undefined}
                    onChange={(evento) => editar(id, "dias", evento.target.value)} />
                  {mostrarErrorDias && <p id={`${diasId}-error`} className="text-xs text-coral-strong">{errorDias}</p>}
                </div>
                <div className="col-span-2 sm:col-span-1 sm:min-w-16 sm:pt-6">
                  {hasta !== null && (
                    <Button type="button" variant="ghost" className="min-h-12"
                      aria-label={`Quitar tramo ${indice + 1}`} onClick={() => {
                      actualizar(filas.filter((fila) => fila.id !== id));
                      botonAgregar.current?.focus();
                    }}>
                      Quitar
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <div className="space-y-1">
          <Button ref={botonAgregar} type="button" variant="outline" className="min-h-12"
            aria-describedby={`${prefijo}-agregar`} aria-disabled={!puedeAgregar || undefined} onClick={agregar}>
            <Plus aria-hidden="true" /> Agregar tramo
          </Button>
          <p id={`${prefijo}-agregar`} className="text-sm text-text-2">
            {puedeAgregar
              ? "Al agregar, se divide el tramo sin tope. Al quitar, el siguiente cubre ese rango."
              : "Completá los topes anteriores y dejá lugar antes del último tramo para poder agregar otro."}
          </p>
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="ghost" className="min-h-12" disabled={!hayCambios || pendiente}
          onClick={() => { actualizar(base); setValidar(false); }}>
          Descartar cambios
        </Button>
        <Button type="submit" disabled={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : "Guardar escala"}
        </Button>
      </div>
      {aviso.error && <Alerta>{aviso.error}</Alerta>}
      <div role="status">{aviso.guardada && <p className="text-sm">Escala guardada.</p>}</div>
    </form>
  );
}
