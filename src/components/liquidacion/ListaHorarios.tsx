import type { EmpleadoHorarioVista } from "@/application/liquidacion/CargarHoras";
import { FormularioCargaHoras, type EstadoCargaHoras } from "./FormularioCargaHoras";

export function ListaHorarios({ empleados, anio, mes, accion }: {
  readonly empleados: readonly EmpleadoHorarioVista[];
  readonly anio: number;
  readonly mes: number;
  readonly accion: (estado: EstadoCargaHoras, form: FormData) => Promise<EstadoCargaHoras>;
}) {
  if (empleados.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <h2 className="text-[15px] font-semibold text-text">Sin empleados por hora en el período</h2>
        <p className="mt-1 text-sm text-text-2">No hay legajos con categoría horaria dentro de tu alcance para este mes.</p>
      </div>
    );
  }

  return (
    <ul aria-label="Empleados por hora del período" className="space-y-4">
      {empleados.map((empleado) => (
        <li key={empleado.empleadoId} className="space-y-3 rounded-lg border border-border bg-surface p-5 shadow-card">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-semibold text-text">
              {empleado.apellido}, {empleado.nombres} <span className="font-normal text-text-2">· {empleado.legajo}</span>
            </h3>
            <p className="text-sm text-text-2">
              {empleado.categoria}
              {" · "}
              {empleado.horas === null ? "Sin carga" : <><strong className="text-text">{empleado.horas} horas</strong>{empleado.observaciones ? ` · ${empleado.observaciones}` : ""}</>}
            </p>
          </div>
          <FormularioCargaHoras empleadoId={empleado.empleadoId} anio={anio} mes={mes}
            horasInicial={empleado.horas} accion={accion} />
        </li>
      ))}
    </ul>
  );
}
