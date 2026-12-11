"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import type {
  OpcionEmpleadoBusqueda,
  PropositoBusquedaEmpleado,
  ResultadoBusquedaEmpleados,
} from "@/application/personal/BuscarEmpleados";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type BuscarEmpleadosFn = (
  termino: string,
  pagina: number,
  senal?: AbortSignal,
) => Promise<ResultadoBusquedaEmpleados>;

function etiquetaDe(opcion: OpcionEmpleadoBusqueda): string {
  return `${opcion.apellido}, ${opcion.nombres} · Legajo ${opcion.legajo}`;
}

const ESPERA_ENTRE_BUSQUEDAS_MS = 200;

/**
 * Buscador reutilizable de empleados (M1.1): combobox accesible que busca en
 * el servidor por nombre, apellido o número de legajo, pagina los resultados
 * y deja el id elegido en un campo oculto con el nombre del formulario. La
 * búsqueda va con el propósito del formulario; el servidor vuelve a verificar
 * permiso, alcance y elegibilidad antes de leer, y al guardar se revalida.
 */
export function BuscadorEmpleado({ id, nombre, etiqueta, proposito, buscar, requerido = true, valorInicial = null, ayuda, alElegir }: {
  readonly id: string;
  readonly nombre: string;
  readonly etiqueta: string;
  readonly proposito: PropositoBusquedaEmpleado;
  /** Solo para pruebas: por defecto consulta el endpoint del servidor. */
  readonly buscar?: BuscarEmpleadosFn;
  readonly requerido?: boolean;
  readonly valorInicial?: OpcionEmpleadoBusqueda | null;
  readonly ayuda?: string;
  /** Notifica la opción elegida (o null al limpiar) para reacciones del formulario. */
  readonly alElegir?: (opcion: OpcionEmpleadoBusqueda | null) => void;
}) {
  const buscarPorDefecto = useCallback<BuscarEmpleadosFn>(async (termino, pagina, senal) => {
    const parametros = new URLSearchParams({ proposito, q: termino, pagina: String(pagina) });
    const respuesta = await fetch(`/personal/buscador-empleados?${parametros.toString()}`, {
      signal: senal,
      headers: { Accept: "application/json" },
    });
    if (!respuesta.ok) throw new Error("No se pudo buscar.");
    return respuesta.json() as Promise<ResultadoBusquedaEmpleados>;
  }, [proposito]);
  const buscarFn = buscar ?? buscarPorDefecto;

  const [texto, setTexto] = useState(() => (valorInicial ? etiquetaDe(valorInicial) : ""));
  const [seleccionado, setSeleccionado] = useState<OpcionEmpleadoBusqueda | null>(valorInicial);
  const seleccionadoRef = useRef(valorInicial);
  const terminoRef = useRef("");
  const [resultados, setResultados] = useState<readonly OpcionEmpleadoBusqueda[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [paginas, setPaginas] = useState(1);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);
  const [cargando, setCargando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [buscadoPara, setBuscadoPara] = useState<string | null>(null);
  const [mostrarError, setMostrarError] = useState(false);
  const secuencia = useRef(0);
  const controlador = useRef<AbortController | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * Invalida todo lo que pueda mostrar opciones de una consulta anterior:
   * aborta la petición en curso, descarta su respuesta por secuencia y cancela
   * el debounce todavía pendiente. Sin esto, durante los 200 ms entre una
   * tecla y la próxima búsqueda una respuesta vieja podía mostrarse y elegirse.
   */
  const invalidarBusqueda = () => {
    secuencia.current += 1;
    controlador.current?.abort();
    controlador.current = null;
    if (temporizador.current) {
      clearTimeout(temporizador.current);
      temporizador.current = null;
    }
  };

  /**
   * Consulta al servidor. Se invoca desde el temporizador de debounce y desde
   * los botones de página/reintento, nunca desde el cuerpo de un efecto. Una
   * respuesta tardía se descarta por número de secuencia, además de abortar.
   */
  const consultar = useCallback(async (terminoBuscado: string, paginaBuscada: number) => {
    terminoRef.current = terminoBuscado;
    if (!terminoBuscado) {
      secuencia.current += 1;
      controlador.current?.abort();
      setResultados([]);
      setBuscadoPara(null);
      setCargando(false);
      setFallo(false);
      return;
    }
    // El texto es la etiqueta de la opción ya elegida: no hay nada que buscar.
    if (seleccionadoRef.current && etiquetaDe(seleccionadoRef.current) === terminoBuscado) return;

    const senal = new AbortController();
    controlador.current?.abort();
    controlador.current = senal;
    const propia = ++secuencia.current;
    setCargando(true);
    setFallo(false);
    setAbierto(true);
    try {
      const respuesta = await buscarFn(terminoBuscado, paginaBuscada, senal.signal);
      if (propia !== secuencia.current) return;
      setResultados(respuesta.resultados);
      setTotal(respuesta.total);
      setPaginas(respuesta.paginas);
      setPagina(respuesta.pagina);
      setBuscadoPara(terminoBuscado);
      setActivo(-1);
      setCargando(false);
    } catch (error) {
      if (propia !== secuencia.current || senal.signal.aborted) return;
      if (error instanceof DOMException && error.name === "AbortError") return;
      setResultados([]);
      setFallo(true);
      setCargando(false);
    }
  }, [buscarFn]);

  // Debounce: no buscar en cada tecla. El temporizador vive en una ref para
  // que Escape pueda cancelarlo antes de que dispare.
  useEffect(() => {
    temporizador.current = setTimeout(() => {
      temporizador.current = null;
      setPagina(1);
      void consultar(texto.trim(), 1);
    }, ESPERA_ENTRE_BUSQUEDAS_MS);
    return () => {
      if (temporizador.current) {
        clearTimeout(temporizador.current);
        temporizador.current = null;
      }
    };
  }, [consultar, texto]);

  // Al desmontar, cancelar la búsqueda en curso.
  useEffect(() => () => controlador.current?.abort(), []);

  // Texto escrito sin elección no es una selección válida para el navegador.
  useEffect(() => {
    const entrada = document.getElementById(id);
    if (entrada instanceof HTMLInputElement) {
      entrada.setCustomValidity(requerido && !seleccionado ? "Seleccioná un empleado de la lista." : "");
    }
  }, [id, requerido, seleccionado]);

  const irAPagina = (nuevaPagina: number) => {
    setPagina(nuevaPagina);
    void consultar(terminoRef.current, nuevaPagina);
  };

  const elegir = (opcion: OpcionEmpleadoBusqueda) => {
    invalidarBusqueda();
    seleccionadoRef.current = opcion;
    setSeleccionado(opcion);
    setTexto(etiquetaDe(opcion));
    setResultados([]);
    setAbierto(false);
    setActivo(-1);
    setFallo(false);
    setMostrarError(false);
    alElegir?.(opcion);
    document.getElementById(id)?.focus();
  };

  const limpiar = () => {
    invalidarBusqueda();
    seleccionadoRef.current = null;
    terminoRef.current = "";
    setSeleccionado(null);
    setTexto("");
    setResultados([]);
    setTotal(0);
    setPagina(1);
    setPaginas(1);
    setAbierto(false);
    setActivo(-1);
    setFallo(false);
    setBuscadoPara(null);
    setMostrarError(false);
    document.getElementById(id)?.focus();
  };

  const alCambiarTexto = (valor: string) => {
    setTexto(valor);
    setPagina(1);
    setActivo(-1);
    // Cada cambio invalida lo anterior en el acto: no quedan opciones de otra
    // consulta para mirar ni para elegir mientras corre el debounce.
    invalidarBusqueda();
    setResultados([]);
    setBuscadoPara(null);
    setFallo(false);
    setCargando(false);
    if (seleccionado && valor !== etiquetaDe(seleccionado)) {
      seleccionadoRef.current = null;
      setSeleccionado(null);
    }
    setAbierto(valor.trim().length > 0);
  };

  const alTeclear = (evento: React.KeyboardEvent<HTMLInputElement>) => {
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      if (resultados.length === 0) return;
      setAbierto(true);
      setActivo((actual) => Math.min(actual + 1, resultados.length - 1));
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setActivo((actual) => Math.max(actual - 1, -1));
    } else if (evento.key === "Enter") {
      if (abierto && activo >= 0 && resultados[activo]) {
        evento.preventDefault();
        elegir(resultados[activo]);
      }
    } else if (evento.key === "Escape") {
      // Cierra y ademas cancela lo pendiente: sin esto, el debounce vencía
      // despues del Escape y el panel reaparecia solo.
      const habiaPendiente = temporizador.current !== null;
      invalidarBusqueda();
      if (abierto || habiaPendiente || cargando) evento.preventDefault();
      setCargando(false);
      setFallo(false);
      setAbierto(false);
      setActivo(-1);
    }
    // Tab no cierra acá: el foco entra a los botones del panel (Limpiar,
    // Anterior, Siguiente, Reintentar) y el panel se cierra al salir del
    // control completo (onBlur del contenedor), no al primer Tab.
  };

  const descripcionIds = [
    ayuda ? `${id}-ayuda` : null,
    mostrarError && requerido && !seleccionado ? `${id}-error` : null,
  ].filter(Boolean).join(" ") || undefined;
  const idOpcion = (indice: number) => `${id}-opcion-${resultados[indice]?.id ?? indice}`;
  const mostrarPanel = abierto && (cargando || fallo || resultados.length > 0 || buscadoPara !== null);
  // La lista solo existe en el DOM cuando hay opciones para mostrar; fuera de
  // ese caso, aria-controls no debe nombrar un destino inexistente.
  const hayLista = mostrarPanel && !cargando && !fallo && resultados.length > 0;

  return (
    <div className="space-y-1"
      onBlur={(evento) => {
        if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) {
          setAbierto(false);
          setActivo(-1);
        }
      }}>
      <Label htmlFor={id}>{etiqueta}</Label>
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-sm text-text-2">{ayuda}</p>
      )}

      <div className="relative">
        <div className="flex items-start gap-2">
          <div className="relative flex-1">
            <Search size={16} aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-3" />
            <Input
              id={id}
              type="text"
              role="combobox"
              aria-expanded={mostrarPanel}
              aria-controls={hayLista ? `${id}-resultados` : undefined}
              aria-activedescendant={abierto && activo >= 0 ? idOpcion(activo) : undefined}
              aria-autocomplete="list"
              aria-invalid={mostrarError && requerido && !seleccionado ? true : undefined}
              aria-describedby={descripcionIds}
              autoComplete="off"
              placeholder="Buscar por nombre, apellido o legajo"
              required={requerido}
              value={texto}
              onChange={(evento) => alCambiarTexto(evento.target.value)}
              onKeyDown={alTeclear}
              onInvalid={() => setMostrarError(true)}
              onFocus={() => { if (resultados.length > 0) setAbierto(true); }}
              className="min-h-12 pl-9 text-base"
            />
          </div>
          {(texto || seleccionado) && (
            <Button type="button" variant="outline" onClick={limpiar} className="min-h-12 shrink-0 px-3">
              <X size={16} aria-hidden="true" />
              Limpiar búsqueda
            </Button>
          )}
        </div>

        <input type="hidden" name={nombre} value={seleccionado?.id ?? ""} />

        {mostrarPanel && (
          <div className="absolute z-10 mt-1 w-full rounded-lg border border-border bg-surface shadow-card">
            {cargando && (
              <p role="status" aria-busy="true" className="px-3 py-3 text-sm text-text-2">Buscando…</p>
            )}
            {fallo && !cargando && (
              <div className="space-y-2 px-3 py-3">
                <p role="alert" className="text-sm text-coral-strong">No se pudo buscar. Revisá la conexión y reintentá.</p>
                <Button type="button" variant="outline" onClick={() => void consultar(terminoRef.current, pagina)} className="min-h-11">
                  Reintentar
                </Button>
              </div>
            )}
            {!cargando && !fallo && resultados.length > 0 && (
              <>
                <ul id={`${id}-resultados`} role="listbox" aria-label={etiqueta} tabIndex={-1} className="max-h-64 overflow-y-auto py-1">
                  {resultados.map((opcion, indice) => (
                    <li
                      key={opcion.id}
                      id={idOpcion(indice)}
                      role="option"
                      aria-selected={indice === activo}
                      onMouseEnter={() => setActivo(indice)}
                      onMouseDown={(evento) => evento.preventDefault()}
                      onClick={() => elegir(opcion)}
                      className={cn(
                        "min-h-11 cursor-pointer px-3 py-2 text-base",
                        indice === activo ? "bg-surface-2" : undefined,
                      )}
                    >
                      {etiquetaDe(opcion)}
                    </li>
                  ))}
                </ul>
                {paginas > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2">
                    <Button type="button" variant="outline" disabled={pagina <= 1}
                      onClick={() => irAPagina(Math.max(1, pagina - 1))} className="min-h-11">
                      Anterior
                    </Button>
                    <span className="text-sm text-text-2">Página {pagina} de {paginas} · {total} coincidencias</span>
                    <Button type="button" variant="outline" disabled={pagina >= paginas}
                      onClick={() => irAPagina(Math.min(paginas, pagina + 1))} className="min-h-11">
                      Siguiente
                    </Button>
                  </div>
                )}
              </>
            )}
            {!cargando && !fallo && resultados.length === 0 && buscadoPara !== null && (
              <p role="status" className="px-3 py-3 text-sm text-text-2">Sin coincidencias para «{buscadoPara}».</p>
            )}
          </div>
        )}
      </div>

      {seleccionado && (
        <p role="status" className="text-sm text-green">Seleccionado: {etiquetaDe(seleccionado)}</p>
      )}
      {mostrarError && requerido && !seleccionado && (
        <p id={`${id}-error`} role="alert" className="text-sm text-coral-strong">
          Seleccioná un empleado de la lista.
        </p>
      )}
    </div>
  );
}
