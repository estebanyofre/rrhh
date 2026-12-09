import { ShieldAlert } from "lucide-react";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import type { EstadoAnulacion } from "./FormularioAnularSancion";

const fecha = (valor: string) => valor.split("-").reverse().join("/");

export interface SancionEnListado {
  readonly id: string;
  readonly empleado: string;
  readonly titulo: string;
  readonly nivel: string;
  readonly aplicacion: string;
  readonly vencimiento: string;
  readonly estado: string;
}

interface Props {
  readonly sanciones: readonly SancionEnListado[];
  readonly puedeAnular: boolean;
  readonly anular: (objetivo: string, estado: EstadoAnulacion, form: FormData) => Promise<EstadoAnulacion>;
}

export function ListaSanciones({ sanciones, puedeAnular, anular }: Props) {
  if (sanciones.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface-2 text-text-3">
          <ShieldAlert size={24} aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-[15px] font-semibold text-text">No hay sanciones para mostrar</h2>
        <p className="mt-1 text-sm text-text-2">Probá con otro filtro o registrá la primera sanción.</p>
      </div>
    );
  }

  return (
    <div className="@container">
      <ul aria-label="Sanciones registradas" className="divide-y rounded-lg border border-border bg-surface shadow-card @min-[44rem]:hidden">
        {sanciones.map((sancion) => (
          <li key={sancion.id} className="space-y-2 p-4">
            <p className="font-semibold text-text">{sancion.titulo}</p>
            <p className="text-sm text-text-2">{sancion.empleado} · {sancion.nivel}</p>
            <p className="text-sm text-text-2">
              Aplicación: <time dateTime={sancion.aplicacion}>{fecha(sancion.aplicacion)}</time> · Vencimiento:{" "}
              <time dateTime={sancion.vencimiento}>{fecha(sancion.vencimiento)}</time>
            </p>
            <p className="text-sm capitalize text-text-2">{sancion.estado.toLowerCase()}</p>
            <AccionesSancion sancion={sancion} puedeAnular={puedeAnular} anular={anular} />
          </li>
        ))}
      </ul>
      <div tabIndex={0} role="region" aria-label="Tabla de sanciones registradas"
        className="hidden overflow-x-auto rounded-lg border border-border bg-surface shadow-card focus-visible:foco-visible @min-[44rem]:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Sanciones registradas</caption>
          <thead className="bg-surface-2 text-xs font-medium uppercase tracking-wide text-text-2">
            <tr>
              {["Empleado", "Motivo", "Nivel", "Aplicación", "Vencimiento", "Estado", ...(puedeAnular ? ["Acciones"] : [])].map((titulo) => (
                <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sanciones.map((sancion) => (
              <tr key={sancion.id} className="border-t border-border hover:bg-surface-2">
                <th scope="row" className="px-4 py-3 font-medium text-text">{sancion.empleado}</th>
                <td className="px-4 py-3 text-text-2">{sancion.titulo}</td>
                <td className="px-4 py-3 text-text-2">{sancion.nivel}</td>
                <td className="px-4 py-3 text-text-2"><time dateTime={sancion.aplicacion}>{fecha(sancion.aplicacion)}</time></td>
                <td className="px-4 py-3 text-text-2"><time dateTime={sancion.vencimiento}>{fecha(sancion.vencimiento)}</time></td>
                <td className="px-4 py-3 capitalize text-text-2">{sancion.estado.toLowerCase()}</td>
                {puedeAnular && (
                  <td className="px-4 py-3"><AccionesSancion sancion={sancion} puedeAnular={puedeAnular} anular={anular} /></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AccionesSancion({ sancion, puedeAnular, anular }: {
  readonly sancion: SancionEnListado;
  readonly puedeAnular: boolean;
  readonly anular: Props["anular"];
}) {
  if (!puedeAnular || sancion.estado === "ANULADA") return null;
  return (
    <AccionesFila>
      <BotonConfirmacion
        accion={anular.bind(null, sancion.id)}
        etiqueta="Anular"
        titulo={`Anular la sanción de ${sancion.empleado}`}
        descripcion="La sanción quedará marcada como anulada y conservará su motivo. La anulación es definitiva."
        etiquetaConfirmar="Anular definitivamente"
        icono="anular"
      >
        <div className="space-y-1">
          <label htmlFor={`motivo-${sancion.id}`} className="text-sm font-medium text-text">Motivo de la anulación</label>
          <textarea id={`motivo-${sancion.id}`} name="motivo" required rows={3}
            className="block w-full rounded-sm border border-border-control bg-surface p-2 text-sm" />
        </div>
      </BotonConfirmacion>
    </AccionesFila>
  );
}
