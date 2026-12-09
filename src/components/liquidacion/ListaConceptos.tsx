import type { ConceptoVista } from "@/application/liquidacion/GestionarConceptos";
import { FormularioTasa } from "./FormularioTasa";
import type { EstadoTasa } from "./FormularioTasa";

const fecha = (valor: string) => valor.split("-").reverse().join("/");

const formatear = (tasa: number) => (tasa / 1000).toLocaleString("es-AR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export function ListaConceptos({ conceptos, accion }: {
  readonly conceptos: readonly ConceptoVista[];
  readonly accion: (estado: EstadoTasa, form: FormData) => Promise<EstadoTasa>;
}) {
  if (conceptos.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <h2 className="text-[15px] font-semibold text-text">Todavía no hay conceptos cargados</h2>
        <p className="mt-1 text-sm text-text-2">Los conceptos iniciales se crean con cada empresa.</p>
      </div>
    );
  }

  return (
    <ul aria-label="Conceptos y tasas" className="space-y-4">
      {conceptos.map((concepto) => {
        const vigente = concepto.valores.find((v) => v.vigenteHasta === null);
        return (
          <li key={concepto.id} className="space-y-3 rounded-lg border border-border bg-surface p-5 shadow-card">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold text-text">{concepto.nombre} <span className="font-normal text-text-2">· {concepto.codigo}</span></h3>
              <p className="text-sm text-text-2">
                {concepto.tipo === "APORTE" ? "Aporte" : "Contribución"}
                {" · "}
                {vigente ? <>Vigente: <strong className="text-text">{formatear(vigente.tasa)}%</strong> desde {fecha(vigente.vigenteDesde)}</> : "Sin tasa cargada"}
              </p>
            </div>
            <FormularioTasa conceptoId={concepto.id} accion={accion} />
            {concepto.valores.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm" aria-label={`Historial de tasas de ${concepto.nombre}`}>
                  <thead className="text-xs font-medium uppercase tracking-wide text-text-2">
                    <tr>
                      <th scope="col" className="py-1 pr-4">Tasa</th>
                      <th scope="col" className="py-1 pr-4">Desde</th>
                      <th scope="col" className="py-1">Hasta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {concepto.valores.map((valor) => (
                      <tr key={valor.id} className="border-t border-border">
                        <td className="py-1 pr-4 text-text-2">{formatear(valor.tasa)}%</td>
                        <td className="py-1 pr-4 text-text-2"><time dateTime={valor.vigenteDesde}>{fecha(valor.vigenteDesde)}</time></td>
                        <td className="py-1 text-text-2">{valor.vigenteHasta ? <time dateTime={valor.vigenteHasta}>{fecha(valor.vigenteHasta)}</time> : "Vigente"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
