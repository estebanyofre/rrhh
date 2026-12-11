import type { GrupoCoberturaVista } from "@/application/vacaciones/GestionarGruposCobertura";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { AccionesFila } from "@/components/ui/acciones-fila";

interface Props {
  readonly grupos: readonly GrupoCoberturaVista[];
  readonly rutaEditar: (grupoId: number) => string;
  readonly desactivar: (objetivo: string, estado: EstadoConfirmacion, form: FormData) => Promise<EstadoConfirmacion>;
}

export function ListaGruposCobertura({ grupos, rutaEditar, desactivar }: Props) {
  if (grupos.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <h3 className="text-[15px] font-semibold text-text">Todavía no hay grupos de cobertura</h3>
        <p className="mt-1 text-sm text-text-2">Creá el primero con el formulario de arriba.</p>
      </div>
    );
  }

  return (
    <ul aria-label="Grupos de cobertura de vacaciones" className="space-y-3">
      {grupos.map((grupo) => (
        <li key={grupo.grupoId} className="rounded-lg border border-border bg-surface p-4 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-semibold text-text">
                {grupo.nombre}
                {!grupo.activo && (
                  <span className="ml-2 rounded-sm bg-surface-2 px-1.5 py-0.5 text-xs font-medium text-text-2">inactivo</span>
                )}
              </p>
              <p className="text-sm text-text-2">
                Cobertura mínima: {grupo.minimo} {grupo.minimo === 1 ? "integrante" : "integrantes"} con jornada cada día
              </p>
              <p className="text-sm text-text-2">
                {grupo.integrantes.length === 0
                  ? "Sin integrantes."
                  : `Integrantes: ${grupo.integrantes.map((i) => `${i.nombreCompleto} (${i.legajo})`).join(", ")}`}
              </p>
            </div>
            {grupo.activo && (
              <AccionesFila>
                <a href={rutaEditar(grupo.grupoId)}
                  className="inline-flex min-h-9 items-center rounded-sm border border-border-control px-3 text-sm font-medium hover:bg-surface-2">
                  Editar
                </a>
                <BotonConfirmacion
                  accion={desactivar.bind(null, String(grupo.grupoId))}
                  etiqueta="Desactivar"
                  titulo={`Desactivar el grupo ${grupo.nombre}`}
                  descripcion="El grupo deja de advertir sobre cobertura y no se puede elegir en nuevas solicitudes. Sus datos y su historial quedan guardados."
                  etiquetaConfirmar="Desactivar grupo"
                  icono="anular"
                  variant="outline"
                />
              </AccionesFila>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
