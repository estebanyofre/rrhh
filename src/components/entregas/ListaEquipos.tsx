import type { EquipoVista } from "@/application/entregas/ConsultarEntregas";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";

/** Equipos identificados con baja desde la grilla (UC-47, RN-EQU-04). */
export function ListaEquipos({ equipos, puedeAdministrar, darDeBaja }: {
  readonly equipos: readonly EquipoVista[];
  readonly puedeAdministrar: boolean;
  readonly darDeBaja?: (estado: { error?: string }, form: FormData) => Promise<{ error?: string }>;
}) {
  if (equipos.length === 0) {
    return <p className="text-sm text-text-2">Sin equipos que coincidan con la búsqueda.</p>;
  }
  return (
    <ul className="space-y-2 text-sm">
      {equipos.map((equipo) => (
        <li key={equipo.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border bg-surface p-3">
          <span className="font-medium">{equipo.codigoInterno}</span>
          <span>{equipo.articuloNombre}</span>
          {equipo.detalle && <span className="text-text-2">{equipo.detalle}</span>}
          <span className="text-text-2 capitalize">{equipo.estado.toLowerCase()}</span>
          <span className="text-text-2">{equipo.depositoNombre}</span>
          {equipo.estado === "ASIGNADO" && equipo.empleadoNombre && (
            <span>Asignado a {equipo.empleadoNombre} (legajo {equipo.empleadoLegajo})</span>
          )}
          {puedeAdministrar && darDeBaja && (equipo.estado === "DISPONIBLE" || equipo.estado === "NO_APTO") && (
            <BotonConfirmacion
              accion={darDeBaja}
              etiqueta="Dar de baja"
              titulo={`Dar de baja ${equipo.codigoInterno}`}
              descripcion="El equipo dejará de estar disponible y no se podrá asignar. Su identificación y sus asignaciones anteriores se conservan en la historia. Si está asignado, primero hay que registrar su devolución."
              etiquetaConfirmar="Sí, dar de baja"
              camposOcultos={{ equipo: String(equipo.id) }}
              icono="eliminar"
            />
          )}
        </li>
      ))}
    </ul>
  );
}
