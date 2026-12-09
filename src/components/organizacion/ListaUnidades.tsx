import { Building2, CircleCheck, CircleSlash } from "lucide-react";
import { cn } from "cn";
import type { UnidadNegocioResumen } from "@/application/organizacion/ListarUnidades";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";

interface Props {
  readonly unidades: readonly UnidadNegocioResumen[];
  readonly editables?: ReadonlySet<number>;
  readonly desactivar?: (estado: { error?: string }, form: FormData) => Promise<{ error?: string }>;
}

export function ListaUnidades({ unidades, editables, desactivar }: Props) {
  if (unidades.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface-2 text-text-3">
          <Building2 size={24} aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-[15px] font-semibold text-text">Todavía no hay unidades de negocio</h2>
        <p className="mt-1 text-sm text-text-2">Cuando se cree la primera, va a aparecer en esta lista.</p>
      </div>
    );
  }

  const conAcciones = Boolean(editables?.size);

  return (
    <>
      <ul
        aria-label="Unidades de negocio en tarjetas"
        className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface shadow-card md:hidden"
      >
        {unidades.map((unidad) => (
          <li key={unidad.id} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="font-medium text-text">{unidad.nombre}</p>
              <EstadoDeUnidad activa={unidad.activa} />
            </div>
            <p className="text-xs font-medium uppercase tracking-wide text-text-3 tnum">{unidad.codigo}</p>
            {editables?.has(unidad.id) && <AccionesUnidad unidad={unidad} desactivar={desactivar} />}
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
                <th scope="col" className="px-5 py-3">Código</th>
                <th scope="col" className="px-5 py-3">Nombre</th>
                <th scope="col" className="px-5 py-3">Estado</th>
                {conAcciones && <th scope="col" className="px-5 py-3">Acciones</th>}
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
                  {conAcciones && (
                    <td className="px-5 py-4">
                      {editables?.has(unidad.id) && <AccionesUnidad unidad={unidad} desactivar={desactivar} />}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function AccionesUnidad({ unidad, desactivar }: {
  readonly unidad: UnidadNegocioResumen;
  readonly desactivar?: Props["desactivar"];
}) {
  return (
    <AccionesFila
      editarHref={`/administracion/unidades/${unidad.id}/editar`}
      etiquetaEditar={`Editar unidad: ${unidad.nombre}`}
    >
      {unidad.activa && desactivar && (
        <BotonConfirmacion
          accion={desactivar}
          etiqueta="Desactivar"
          titulo={`Desactivar ${unidad.nombre}`}
          descripcion="La unidad quedará inactiva y conservará su código y su historial. No se podrá usar en asignaciones nuevas."
          etiquetaConfirmar="Sí, desactivar"
          camposOcultos={{ unidad: String(unidad.id) }}
          icono="anular"
        />
      )}
    </AccionesFila>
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
