import Link from "next/link";
import type { ConceptoVista } from "@/application/liquidacion/GestionarConceptos";

const ETIQUETA_TIPO: Record<string, string> = {
  APORTE: "Aporte", CONTRIBUCION: "Contribución",
  BONIFICACION: "Bonificación", DESCUENTO: "Descuento",
};
const ETIQUETA_ETAPA: Record<string, string> = { BRUTO: "Bruto", NETO: "Neto" };
const ETIQUETA_FORMA: Record<string, string> = { FIJO: "Fijo", PORCENTAJE: "Porcentaje" };
/** La tasa viene en milésimas de punto porcentual (11 % es 11000). */
const porcentaje = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });

export interface FiltrosConceptos {
  readonly q: string;
  readonly tipo: string;
  readonly etapa: string;
  readonly estado: string;
}

/** UC-28 · M4.1: listado con búsqueda y filtros por tipo, etapa y estado. */
export function ListaConceptos({ conceptos, filtros, rutaDetalle }: {
  readonly conceptos: readonly ConceptoVista[];
  readonly filtros: FiltrosConceptos;
  readonly rutaDetalle: (id: number) => string;
}) {
  const vigente = (concepto: ConceptoVista) => concepto.valores.find((v) => v.vigenteHasta === null);
  const etapaDe = (concepto: ConceptoVista) => vigente(concepto)?.etapa ?? null;
  const formaDe = (concepto: ConceptoVista) => vigente(concepto)?.forma ?? null;

  return (
    <div className="space-y-4">
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="min-w-56 flex-1 space-y-1">
          <label htmlFor="filtro-q" className="text-sm font-medium">Buscar</label>
          <input id="filtro-q" name="q" type="search" defaultValue={filtros.q}
            placeholder="Código o nombre"
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm" />
        </div>
        <div className="space-y-1">
          <label htmlFor="filtro-tipo" className="text-sm font-medium">Tipo</label>
          <select id="filtro-tipo" name="tipo" defaultValue={filtros.tipo}
            className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="">Todos</option>
            <option value="APORTE">Aportes</option>
            <option value="CONTRIBUCION">Contribuciones</option>
            <option value="BONIFICACION">Bonificaciones</option>
            <option value="DESCUENTO">Descuentos</option>
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="filtro-etapa" className="text-sm font-medium">Etapa</label>
          <select id="filtro-etapa" name="etapa" defaultValue={filtros.etapa}
            className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="">Todas</option>
            <option value="BRUTO">Bruto</option>
            <option value="NETO">Neto</option>
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="filtro-estado" className="text-sm font-medium">Estado</label>
          <select id="filtro-estado" name="estado" defaultValue={filtros.estado}
            className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="">Todos</option>
            <option value="activo">Activos</option>
            <option value="inactivo">Inactivos</option>
          </select>
        </div>
        <button type="submit"
          className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-2">
          Aplicar filtros
        </button>
      </form>

      {conceptos.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
          <h2 className="text-[15px] font-semibold text-text">Nada para mostrar acá</h2>
          <p className="mt-1 text-sm text-text-2">Probá otros filtros o creá un concepto nuevo.</p>
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Tabla de conceptos"
          className="overflow-x-auto rounded-lg border border-border bg-surface shadow-card focus-visible:foco-visible">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Conceptos y tasas</caption>
            <thead className="bg-surface-2 text-xs font-medium uppercase tracking-wide text-text-2">
              <tr>
                {["Código", "Nombre", "Tipo", "Etapa", "Forma", "Valor vigente", "Estado", ""].map((titulo) => (
                  <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {conceptos.map((concepto) => {
                const valor = vigente(concepto);
                return (
                  <tr key={concepto.id} className="border-t border-border hover:bg-surface-2">
                    <th scope="row" className="px-4 py-3 font-medium text-text">{concepto.codigo}</th>
                    <td className="px-4 py-3 text-text-2">{concepto.nombre}</td>
                    <td className="px-4 py-3 text-text-2">{ETIQUETA_TIPO[concepto.tipo] ?? concepto.tipo}</td>
                    <td className="px-4 py-3 text-text-2">
                      {etapaDe(concepto) === null ? "—" : ETIQUETA_ETAPA[etapaDe(concepto) ?? ""]}
                    </td>
                    <td className="px-4 py-3 text-text-2">
                      {formaDe(concepto) === null ? "—" : ETIQUETA_FORMA[formaDe(concepto) ?? ""]}
                    </td>
                    <td className="px-4 py-3 text-text-2">
                      {valor === undefined ? "—"
                        : valor.forma === "FIJO"
                          ? `Monto fijo: ${((valor.montoCentavos ?? 0) / 100).toFixed(2)}`
                          : valor.tasa !== undefined ? `${porcentaje.format(valor.tasa / 1000)} %` : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={concepto.activo ? "text-text-2" : "font-medium text-coral-strong"}>
                        {concepto.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={rutaDetalle(concepto.id)}
                        className="inline-flex min-h-9 items-center rounded-sm border border-border-control px-3 text-sm font-medium hover:bg-surface-2">
                        Ver detalle
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
