import { CalendarDays } from "lucide-react";
import type { FaltaDelMes } from "@/application/disciplina/FaltaDelMes";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";

const fecha = (valor: string) => valor.split("-").reverse().join("/");
const etiqueta = (valor: string) => valor.toLowerCase().replaceAll("_", " ");

interface Props {
  readonly faltas: readonly FaltaDelMes[];
  readonly puedeAbrirDetalle: boolean;
  readonly puedeBorrar: boolean;
  readonly borrar?: (estado: { error?: string }, form: FormData) => Promise<{ error?: string }>;
}

export function ListaFaltas({ faltas, puedeAbrirDetalle, puedeBorrar, borrar }: Props) {
  if (faltas.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface-2 text-text-3">
          <CalendarDays size={24} aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-[15px] font-semibold text-text">No hay faltas para mostrar</h2>
        <p className="mt-1 text-sm text-text-2">Probá con otro mes o limpiá los filtros.</p>
      </div>
    );
  }

  return (
    <div className="@container">
      <ul aria-label="Faltas del mes" className="divide-y rounded-lg border border-border bg-surface shadow-card @min-[44rem]:hidden">
        {faltas.map((falta) => (
          <li key={falta.id} className="space-y-2 p-4">
            <p className="font-semibold text-text">{falta.nombre}</p>
            <p className="text-sm text-text-2">{falta.tipo} · <span className="capitalize">{etiqueta(falta.estado)}</span></p>
            <p className="text-sm text-text-2">
              <time dateTime={falta.desde}>{fecha(falta.desde)}</time> a <time dateTime={falta.hasta}>{fecha(falta.hasta)}</time>
            </p>
            <AccionesFalta falta={falta} puedeAbrirDetalle={puedeAbrirDetalle} puedeBorrar={puedeBorrar} borrar={borrar} />
          </li>
        ))}
      </ul>
      <div tabIndex={0} role="region" aria-label="Tabla de faltas del mes"
        className="hidden overflow-x-auto rounded-lg border border-border bg-surface shadow-card focus-visible:foco-visible @min-[44rem]:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Faltas del mes</caption>
          <thead className="bg-surface-2 text-xs font-medium uppercase tracking-wide text-text-2">
            <tr>
              {["Empleado", "Tipo", "Desde", "Hasta", "Estado", "Acciones"].map((titulo) => (
                <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {faltas.map((falta) => (
              <tr key={falta.id} className="border-t border-border hover:bg-surface-2">
                <th scope="row" className="px-4 py-3 font-medium text-text">{falta.nombre}</th>
                <td className="px-4 py-3 text-text-2">{falta.tipo}</td>
                <td className="px-4 py-3 text-text-2"><time dateTime={falta.desde}>{fecha(falta.desde)}</time></td>
                <td className="px-4 py-3 text-text-2"><time dateTime={falta.hasta}>{fecha(falta.hasta)}</time></td>
                <td className="px-4 py-3 capitalize text-text-2">{etiqueta(falta.estado)}</td>
                <td className="px-4 py-3">
                  <AccionesFalta falta={falta} puedeAbrirDetalle={puedeAbrirDetalle} puedeBorrar={puedeBorrar} borrar={borrar} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AccionesFalta({ falta, puedeAbrirDetalle, puedeBorrar, borrar }: {
  readonly falta: FaltaDelMes;
  readonly puedeAbrirDetalle: boolean;
  readonly puedeBorrar: boolean;
  readonly borrar?: Props["borrar"];
}) {
  if (!puedeAbrirDetalle && !(puedeBorrar && borrar)) return null;
  return (
    <AccionesFila
      editarHref={puedeAbrirDetalle ? `/disciplina/faltas/${falta.id}` : undefined}
      etiquetaEditar={`Ver detalle de la falta de ${falta.nombre}`}
      textoEditar="Ver detalle"
      iconoEditar="ver"
    >
      {puedeBorrar && borrar && (
        <BotonConfirmacion
          accion={borrar}
          etiqueta="Borrar"
          titulo={`Borrar la falta de ${falta.nombre}`}
          descripcion={`Se borrarán la falta del ${fecha(falta.desde)} al ${fecha(falta.hasta)} y sus certificados. Esta acción no se puede deshacer.`}
          etiquetaConfirmar="Sí, borrar"
          camposOcultos={{ falta: falta.id }}
        />
      )}
    </AccionesFila>
  );
}
