import { Building2, CircleCheck, CircleSlash } from "lucide-react";
import { cn } from "cn";
import type { UnidadNegocioResumen } from "@/application/organizacion/ListarUnidades";
import Link from "next/link";

interface Props {
  readonly unidades: readonly UnidadNegocioResumen[];
  readonly editables?: ReadonlySet<number>;
}

export function ListaUnidades({ unidades, editables }: Props) {
  const activas = unidades.filter((unidad) => unidad.activa).length;

  return (
    <section aria-labelledby="titulo-unidades" className="space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-text-3">Administración</p>
          <h1 id="titulo-unidades" className="text-[28px] font-[650] leading-tight text-text">
            Unidades de negocio
          </h1>
          <p className="text-sm text-text-2">
            {unidades.length} {unidades.length === 1 ? "unidad" : "unidades"} · {activas}{" "}
            {activas === 1 ? "activa" : "activas"}
          </p>
        </div>
        <span
          aria-hidden="true"
          className="hidden size-12 shrink-0 items-center justify-center rounded-lg bg-lavender text-purple sm:flex"
        >
          <Building2 size={22} />
        </span>
      </header>

      {unidades.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface-2 text-text-3">
            <Building2 size={24} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-[15px] font-semibold text-text">Todavía no hay unidades de negocio</h2>
          <p className="mt-1 text-sm text-text-2">Cuando se cree la primera, va a aparecer en esta lista.</p>
        </div>
      ) : (
        <>
          <ul
            aria-label="Unidades de negocio en tarjetas"
            className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface shadow-card md:hidden"
          >
            {unidades.map((unidad) => (
              <li key={unidad.id} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium text-text">{unidad.nombre}</p>
                  <EstadoDeUnidad activa={unidad.activa} />
                </div>
                <p className="text-xs font-medium uppercase tracking-wide text-text-3 tnum">{unidad.codigo}</p>
                {editables?.has(unidad.id) && <EditarUnidad unidad={unidad} />}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-lg border border-border bg-surface shadow-card md:block">
            <div className="overflow-x-auto">
              <table
                className="w-full min-w-[32rem] border-collapse text-left text-sm"
                aria-label="Unidades de negocio"
              >
                <thead className="bg-surface-2 text-xs font-medium uppercase tracking-wide text-text-2">
                  <tr>
                    <th scope="col" className="px-5 py-3">
                      Código
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Nombre
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Estado
                    </th>
                    {Boolean(editables?.size) && <th scope="col" className="px-5 py-3">Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {unidades.map((unidad) => (
                    <tr
                      key={unidad.id}
                      className="border-t border-border transition-colors duration-150 hover:bg-surface-2"
                    >
                      <td className="px-5 py-4 font-medium text-text-2 tnum">{unidad.codigo}</td>
                      <td className="px-5 py-4 font-medium text-text">{unidad.nombre}</td>
                      <td className="px-5 py-4">
                        <EstadoDeUnidad activa={unidad.activa} />
                      </td>
                      {Boolean(editables?.size) && <td className="px-5">{editables?.has(unidad.id) && <EditarUnidad unidad={unidad} />}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function EditarUnidad({ unidad }: { readonly unidad: UnidadNegocioResumen }) {
  return (
    <Link href={`/administracion/unidades?editar=${unidad.id}#editar-unidad`}
      aria-label={`Editar unidad: ${unidad.nombre}`} className="inline-flex min-h-11 items-center text-sm text-purple underline">
      Editar
    </Link>
  );
}

function EstadoDeUnidad({ activa }: { readonly activa: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        activa ? "bg-mint text-green" : "bg-surface-3 text-text-3",
      )}
    >
      {activa ? <CircleCheck size={14} aria-hidden="true" /> : <CircleSlash size={14} aria-hidden="true" />}
      {activa ? "Activa" : "Inactiva"}
    </span>
  );
}
