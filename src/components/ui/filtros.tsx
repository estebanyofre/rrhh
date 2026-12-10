import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "./button";
import { Input } from "./input";
import { Label } from "./label";
import { FiltrosDesplegables } from "./filtros-desplegables";

/**
 * Barra de filtros común (docs/05-diseno-de-interfaz.md, 5.3). Los filtros son
 * parámetros de la URL para que la búsqueda se pueda compartir y recargar.
 */
export function BarraFiltros({ accion, children, filtrado, limpiarHref, etiqueta = "Filtrar", cantidadActivos }: {
  readonly accion: string;
  readonly children: ReactNode;
  readonly filtrado: boolean;
  readonly limpiarHref: string;
  readonly etiqueta?: string;
  readonly cantidadActivos?: number;
}) {
  return (
    <div role="search" aria-label="Filtros del listado">
      <FiltrosDesplegables activos={cantidadActivos ?? filtrado}>
        <form action={accion} method="get" className="flex flex-wrap items-end gap-3 p-4">
        {children}
        <button type="submit" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
          {etiqueta}
        </button>
        {filtrado && (
          <Link href={limpiarHref} className={buttonVariants({ variant: "ghost", className: "min-h-11" })}>
            Limpiar filtros
          </Link>
        )}
        </form>
      </FiltrosDesplegables>
    </div>
  );
}

/** Campo de búsqueda libre. Es obligatorio en toda pantalla de listado. */
export function FiltroTexto({ id, name = "buscar", etiqueta, valor, marcador }: {
  readonly id: string;
  readonly name?: string;
  readonly etiqueta: string;
  readonly valor?: string;
  readonly marcador?: string;
}) {
  return (
    <div className="min-w-56 flex-1 space-y-1">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input id={id} name={name} type="search" defaultValue={valor} placeholder={marcador} className="min-h-11" />
    </div>
  );
}

export interface OpcionFiltro {
  readonly valor: string;
  readonly etiqueta: string;
}

/** Selector de un filtro. La opción vacía siempre significa "todos". */
export function FiltroSelect({ id, name, etiqueta, valor, opciones, todos = "Todos", className = "min-w-36" }: {
  readonly id: string;
  readonly name: string;
  readonly etiqueta: string;
  readonly valor?: string;
  readonly opciones: readonly OpcionFiltro[];
  readonly todos?: string;
  readonly className?: string;
}) {
  const seleccion = valor ?? "";
  return (
    <div className={`${className} space-y-1`}>
      <Label htmlFor={id}>{etiqueta}</Label>
      <select id={id} name={name} defaultValue={seleccion}
        className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
        <option value="">{todos}</option>
        {seleccion && !opciones.some(({ valor: opcion }) => opcion === seleccion) && (
          <option value={seleccion}>Selección no disponible</option>
        )}
        {opciones.map(({ valor: opcion, etiqueta: texto }) => (
          <option key={opcion} value={opcion}>{texto}</option>
        ))}
      </select>
    </div>
  );
}
