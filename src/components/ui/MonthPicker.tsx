"use client";

import { useEffect, useId, useRef, useState, type AriaAttributes } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { MESES_ES, hoyISO, mesATexto, mesISO, mesISOValido } from "./fechas";

export interface MonthPickerProps {
  id?: string;
  name?: string;
  /** Valor ISO `YYYY-MM` controlado. */
  value?: string;
  /** Valor ISO `YYYY-MM` inicial cuando no es controlado. */
  defaultValue?: string;
  onChange?: (valorISO: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: AriaAttributes["aria-invalid"];
}

const CLASE_CONTROL =
  "flex h-10 w-full items-center justify-between gap-2 rounded-[10px] border border-border-control bg-surface px-3 text-left text-sm text-text transition-colors duration-150 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-coral-strong aria-invalid:ring-3 aria-invalid:ring-coral-strong/20 disabled:cursor-not-allowed disabled:opacity-60";

function anioDeISO(iso: string): number {
  if (mesISOValido(iso)) return Number(iso.slice(0, 4));
  return Number((hoyISO() as string).slice(0, 4));
}

/**
 * Selector de mes propio (ADR 0008): muestra «Marzo 2027» sin depender del
 * idioma del navegador, elige el mes en un calendario anual en español y
 * entrega `YYYY-MM` en un campo oculto para el formulario.
 */
export function MonthPicker({
  id,
  name,
  value,
  defaultValue,
  onChange,
  min,
  max,
  required = false,
  disabled = false,
  className,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
}: MonthPickerProps) {
  const controlado = value !== undefined;
  const [interno, setInterno] = useState(() => {
    const inicial = controlado ? value : defaultValue;
    return inicial && mesISOValido(inicial) ? inicial : "";
  });
  const [abierto, setAbierto] = useState(false);
  const [anioVista, setAnioVista] = useState(() => anioDeISO(interno));
  const raizRef = useRef<HTMLDivElement>(null);
  const botonVisibleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const idPanel = useId();

  const actual = controlado ? (value ?? "") : interno;
  const mesMostrado = mesISOValido(actual) ? actual : "";

  useEffect(() => {
    if (!abierto) return;
    const panel = panelRef.current;
    const objetivo =
      panel?.querySelector<HTMLButtonElement>('button[data-mes][aria-pressed="true"]:not(:disabled)') ??
      panel?.querySelector<HTMLButtonElement>("button[data-mes]:not(:disabled)");
    objetivo?.focus();
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const alTocarFuera = (evento: MouseEvent) => {
      if (raizRef.current && !raizRef.current.contains(evento.target as Node)) {
        setAbierto(false);
      }
    };
    document.addEventListener("mousedown", alTocarFuera);
    return () => document.removeEventListener("mousedown", alTocarFuera);
  }, [abierto]);

  const cerrar = (devolverFoco: boolean) => {
    setAbierto(false);
    if (devolverFoco) botonVisibleRef.current?.focus();
  };

  const abrir = () => {
    if (disabled) return;
    setAnioVista(anioDeISO(mesMostrado));
    setAbierto(true);
  };

  const alternar = () => {
    if (abierto) {
      setAbierto(false);
      return;
    }
    abrir();
  };

  const elegirMes = (elegido: string) => {
    if (controlado) {
      onChange?.(elegido);
    } else {
      setInterno(elegido);
      onChange?.(elegido);
    }
    cerrar(true);
  };

  const anioAnteriorBloqueado =
    anioVista <= 1 || (min !== undefined && `${String(anioVista - 1).padStart(4, "0")}-12` < min);
  const anioSiguienteBloqueado =
    anioVista >= 9999 || (max !== undefined && `${String(anioVista + 1).padStart(4, "0")}-01` > max);

  const textoVisible = mesATexto(mesMostrado);

  return (
    <div
      ref={raizRef}
      className="relative w-full"
      onKeyDown={(evento) => {
        if (evento.key === "Escape" && abierto) {
          evento.preventDefault();
          evento.stopPropagation();
          cerrar(true);
        }
      }}
    >
      <button
        ref={botonVisibleRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        aria-haspopup="dialog"
        aria-controls={idPanel}
        aria-expanded={abierto}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={alternar}
        onKeyDown={(evento) => {
          if (!abierto && (evento.key === "ArrowDown" || evento.key === "Enter" || evento.key === " ")) {
            evento.preventDefault();
            abrir();
          }
        }}
        className={cn(CLASE_CONTROL, "min-h-10", className)}
      >
        <span className={cn("truncate", !textoVisible && "text-text-3")}>
          {textoVisible || "Elegir mes"}
        </span>
        <CalendarDays size={18} aria-hidden="true" className="shrink-0 text-text-2" />
      </button>
      <input type="hidden" name={name} value={mesMostrado} disabled={disabled} />

      {abierto && (
        <div
          ref={panelRef}
          id={idPanel}
          role="dialog"
          aria-label="Selector de mes"
          className="absolute left-0 top-full z-50 mt-1 w-72 rounded-lg border border-border bg-surface p-3 shadow-dialog"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Año anterior"
              disabled={anioAnteriorBloqueado}
              onClick={() => setAnioVista((anio) => Math.max(1, anio - 1))}
              className="flex size-9 items-center justify-center rounded-md text-text-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-text-disabled disabled:hover:bg-transparent"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <p aria-live="polite" className="text-sm font-semibold text-text">
              {anioVista}
            </p>
            <button
              type="button"
              aria-label="Año siguiente"
              disabled={anioSiguienteBloqueado}
              onClick={() => setAnioVista((anio) => Math.min(9999, anio + 1))}
              className="flex size-9 items-center justify-center rounded-md text-text-2 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-text-disabled disabled:hover:bg-transparent"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MESES_ES.map((nombre, indice) => {
              const valor = mesISO(anioVista, indice + 1);
              const seleccionado = valor === mesMostrado;
              const fuera = (min !== undefined && valor < min) || (max !== undefined && valor > max);
              return (
                <button
                  key={nombre}
                  type="button"
                  data-mes={indice + 1}
                  aria-label={`${nombre} de ${anioVista}`}
                  aria-pressed={seleccionado}
                  disabled={fuera}
                  onClick={() => elegirMes(valor)}
                  className={cn(
                    "min-h-11 rounded-md px-1 text-sm transition-colors",
                    seleccionado
                      ? "bg-dark font-semibold text-on-dark"
                      : "text-text hover:bg-surface-2",
                    "disabled:cursor-not-allowed disabled:text-text-disabled disabled:hover:bg-transparent",
                  )}
                >
                  {nombre}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
