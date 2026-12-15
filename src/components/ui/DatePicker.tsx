"use client";

import { useEffect, useRef, useState, type AriaAttributes } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { Input } from "./input";
import {
  MESES_ES,
  fechaATexto,
  fechaISOValida,
  hoyISO,
  mesEnMinuscula,
  normalizarEntradaFecha,
  textoAFechaISO,
} from "./fechas";

const DIAS_SEMANA = [
  { corto: "Lu", largo: "Lunes" },
  { corto: "Ma", largo: "Martes" },
  { corto: "Mi", largo: "Miércoles" },
  { corto: "Ju", largo: "Jueves" },
  { corto: "Vi", largo: "Viernes" },
  { corto: "Sá", largo: "Sábado" },
  { corto: "Do", largo: "Domingo" },
] as const;

export interface DatePickerProps {
  id?: string;
  name?: string;
  /** Valor ISO controlado (`YYYY-MM-DD`). */
  value?: string;
  /** Valor ISO inicial (`YYYY-MM-DD`) cuando no es controlado. */
  defaultValue?: string;
  /** Recibe el valor ISO o vacío si el texto visible no es una fecha válida. */
  onChange?: (valorISO: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  autoComplete?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: AriaAttributes["aria-invalid"];
}

interface VistaCalendario {
  anio: number;
  mes: number;
}

function vistaDeISO(iso: string): VistaCalendario {
  const base = fechaISOValida(iso) ? iso : hoyISO();
  return { anio: Number(base.slice(0, 4)), mes: Number(base.slice(5, 7)) };
}

function celdasDelMes({ anio, mes }: VistaCalendario): Array<Array<number | null>> {
  const primerDia = new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay();
  const desplazamiento = (primerDia + 6) % 7;
  const totalDias = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const celdas: Array<number | null> = Array.from({ length: desplazamiento }, () => null);
  for (let dia = 1; dia <= totalDias; dia += 1) celdas.push(dia);
  while (celdas.length % 7 !== 0) celdas.push(null);
  const semanas: Array<Array<number | null>> = [];
  for (let indice = 0; indice < celdas.length; indice += 7) {
    semanas.push(celdas.slice(indice, indice + 7));
  }
  return semanas;
}

function isoDe(anio: number, mes: number, dia: number): string {
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/**
 * Selector de fecha calendario propio (ADR 0008): el campo visible siempre
 * muestra y enmascara DD/MM/AAAA sin depender del idioma del navegador, el
 * calendario está en español y el formulario recibe el ISO en un campo oculto.
 */
export function DatePicker({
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
  placeholder = "DD/MM/AAAA",
  autoComplete = "off",
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
}: DatePickerProps) {
  const controlado = value !== undefined;
  const [texto, setTexto] = useState(() => {
    const inicial = controlado ? value : defaultValue;
    return inicial ? fechaATexto(inicial) : "";
  });
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<VistaCalendario>(() => vistaDeISO(textoAFechaISO(texto)));
  const raizRef = useRef<HTMLDivElement>(null);
  const entradaRef = useRef<HTMLInputElement>(null);
  const botonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const ultimoEmitido = useRef<string>(controlado ? (value ?? "") : textoAFechaISO(texto));

  useEffect(() => {
    if (!controlado) return;
    const externo = value ?? "";
    if (externo === ultimoEmitido.current) return;
    ultimoEmitido.current = externo;
    setTexto(fechaATexto(externo));
  }, [controlado, value]);

  const isoMostrado = textoAFechaISO(texto);
  const completa = texto.length === 10;
  const fechaInvalida = texto.trim() !== "" && !isoMostrado;
  const fueraDeRango =
    isoMostrado !== "" &&
    ((min !== undefined && isoMostrado < min) || (max !== undefined && isoMostrado > max));

  let mensajeInvalido = "";
  if (texto.trim() !== "") {
    if (!isoMostrado) {
      mensajeInvalido = completa
        ? "La fecha no existe. Usá DD/MM/AAAA."
        : "Ingresá la fecha completa como DD/MM/AAAA.";
    } else if (min !== undefined && isoMostrado < min) {
      mensajeInvalido = `La fecha debe ser igual o posterior a ${fechaATexto(min)}.`;
    } else if (max !== undefined && isoMostrado > max) {
      mensajeInvalido = `La fecha debe ser igual o anterior a ${fechaATexto(max)}.`;
    }
  }

  useEffect(() => {
    entradaRef.current?.setCustomValidity(mensajeInvalido);
  }, [mensajeInvalido]);

  useEffect(() => {
    if (!abierto) return;
    const panel = panelRef.current;
    const objetivo =
      panel?.querySelector<HTMLButtonElement>('button[data-dia][aria-pressed="true"]:not(:disabled)') ??
      panel?.querySelector<HTMLButtonElement>("button[data-dia]:not(:disabled)");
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

  const emitir = (nuevoTexto: string) => {
    setTexto(nuevoTexto);
    const nuevoIso = textoAFechaISO(nuevoTexto);
    ultimoEmitido.current = nuevoIso;
    onChange?.(nuevoIso);
  };

  const cerrar = (devolverFoco: boolean) => {
    setAbierto(false);
    if (devolverFoco) entradaRef.current?.focus();
  };

  const abrir = () => {
    if (disabled) return;
    setVista(vistaDeISO(isoMostrado));
    setAbierto(true);
  };

  const alternar = () => {
    if (abierto) {
      setAbierto(false);
      return;
    }
    abrir();
  };

  const moverMes = (delta: number) => {
    setVista(({ anio, mes }) => {
      const total = anio * 12 + (mes - 1) + delta;
      const anioDestino = Math.floor(total / 12);
      const mesDestino = ((total % 12) + 12) % 12 + 1;
      return { anio: Math.max(1, anioDestino), mes: mesDestino };
    });
  };

  const elegirDia = (dia: number) => {
    const iso = isoDe(vista.anio, vista.mes, dia);
    emitir(fechaATexto(iso));
    cerrar(true);
  };

  const ariaInvalido =
    ariaInvalid !== undefined
      ? ariaInvalid
      : fechaInvalida && completa
        ? true
        : fueraDeRango
          ? true
          : undefined;

  const hoy = hoyISO();
  const semanas = celdasDelMes(vista);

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
      <Input
        ref={entradaRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete={autoComplete}
        spellCheck={false}
        placeholder={placeholder}
        value={texto}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalido}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        className={cn("pr-10", className)}
        onChange={(evento) => emitir(normalizarEntradaFecha(evento.target.value))}
        onKeyDown={(evento) => {
          if (evento.key === "ArrowDown" && !abierto) {
            evento.preventDefault();
            abrir();
          }
        }}
      />
      <button
        ref={botonRef}
        type="button"
        aria-label="Abrir calendario"
        aria-haspopup="dialog"
        aria-expanded={abierto}
        disabled={disabled}
        onClick={alternar}
        className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-text-2 transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <CalendarDays size={18} aria-hidden="true" />
      </button>
      <input type="hidden" name={name} value={isoMostrado} disabled={disabled} />

      {abierto && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Calendario"
          className="absolute left-0 top-full z-50 mt-1 w-72 rounded-lg border border-border bg-surface p-3 shadow-dialog"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Mes anterior"
              onClick={() => moverMes(-1)}
              className="flex size-9 items-center justify-center rounded-md text-text-2 hover:bg-surface-2"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <p aria-live="polite" className="text-sm font-semibold text-text">
              {MESES_ES[vista.mes - 1]} {vista.anio}
            </p>
            <button
              type="button"
              aria-label="Mes siguiente"
              onClick={() => moverMes(1)}
              className="flex size-9 items-center justify-center rounded-md text-text-2 hover:bg-surface-2"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
          <table
            aria-label={`Calendario de ${MESES_ES[vista.mes - 1]} de ${vista.anio}`}
            className="w-full border-collapse text-center"
          >
            <thead>
              <tr>
                {DIAS_SEMANA.map(({ corto, largo }) => (
                  <th key={largo} scope="col" className="pb-1 text-xs font-medium text-text-3">
                    <abbr title={largo} className="no-underline">
                      {corto}
                    </abbr>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {semanas.map((semana, indiceSemana) => (
                <tr key={indiceSemana}>
                  {semana.map((dia, indiceDia) => {
                    if (dia === null) return <td key={indiceDia} className="h-9" />;
                    const iso = isoDe(vista.anio, vista.mes, dia);
                    const seleccionado = iso === isoMostrado;
                    const fuera = (min !== undefined && iso < min) || (max !== undefined && iso > max);
                    return (
                      <td key={indiceDia} className="p-0.5">
                        <button
                          type="button"
                          data-dia={dia}
                          aria-label={`${dia} de ${mesEnMinuscula(vista.mes)} de ${vista.anio}`}
                          aria-pressed={seleccionado}
                          disabled={fuera}
                          onClick={() => elegirDia(dia)}
                          className={cn(
                            "flex size-9 w-full items-center justify-center rounded-md text-sm tabular-nums transition-colors",
                            seleccionado
                              ? "bg-dark font-semibold text-on-dark"
                              : "text-text hover:bg-surface-2",
                            iso === hoy && !seleccionado && "font-semibold text-purple",
                            "disabled:cursor-not-allowed disabled:text-text-disabled disabled:hover:bg-transparent",
                          )}
                        >
                          {dia}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
