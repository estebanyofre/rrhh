import Link from "next/link";
import type { BloqueIndicador, BloqueIndicadoresVista, FiltrosIndicadores, IndicadoresVista, OpcionIndicador, ValorIndicador } from "@/application/indicadores/ConsultarIndicadores";
import { metricas, valorVisible, type Metrica } from "@/application/indicadores/MetricasIndicadores";
import { importePlanilla } from "@/components/liquidacion/VistaPlanilla";
import { MonthPicker } from "@/components/ui/MonthPicker";

const titulos: Record<BloqueIndicador, string> = { sueldos: "Sueldos", disciplina: "Disciplina", vacaciones: "Vacaciones" };
const numero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const caja = "rounded-lg border border-border bg-surface p-4 shadow-card";
const control = "min-h-11 rounded border border-border-control bg-surface px-3 text-sm";

function mostrar(valor: number | null | undefined, metrica: Metrica) {
  if (valor == null) return "—";
  return metrica.formato === "dinero" ? importePlanilla(valor) :
    metrica.formato === "porcentaje" ? `${numero.format(valor)} %` : numero.format(valor);
}

function Filtro({ nombre, etiqueta, opciones, valor }: {
  nombre: string; etiqueta: string; opciones: OpcionIndicador[]; valor: number | null;
}) {
  return (
    <label className="grid gap-1 text-sm">{etiqueta}
      <select name={nombre} defaultValue={valor ?? ""} className={control}>
        <option value="">Todos</option>
        {opciones.map((opcion) => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}
      </select>
    </label>
  );
}

function GraficoConTabla({ id, titulo, filas, columnas, indice }: {
  id: string; titulo: string; filas: ValorIndicador[]; columnas: Metrica[]; indice: number;
}) {
  const metrica = columnas[indice]!;
  const magnitudes = filas.map((fila) => valorVisible(fila, metrica, indice));
  const maximo = Math.max(1, ...magnitudes.map((v) => Math.abs(v ?? 0)));
  return (
    <section className={`${caja} min-w-0`}>
      <h3 className="font-semibold">{titulo}</h3>
      {filas.length === 0 ? <p className="mt-2 text-sm">No hay datos para estos filtros.</p> : (
        <>
          <ul aria-hidden="true" className="my-4 space-y-2">
            {filas.map((fila, i) => (
              <li key={fila.grupo} className="grid grid-cols-[minmax(5rem,1fr)_2fr] items-center gap-3 text-sm">
                <span>{fila.grupo}</span>
                <div>
                  <span>{mostrar(magnitudes[i], metrica)}</span>
                  {magnitudes[i] != null && <div className="h-2 rounded bg-purple"
                    style={{ width: `${100 * Math.abs(magnitudes[i] ?? 0) / maximo}%` }} />}
                </div>
              </li>
            ))}
          </ul>
          <div role="region" aria-labelledby={`${id}-tabla`} tabIndex={0} className="max-h-80 overflow-auto rounded border border-border">
            <table className="w-full border-separate border-spacing-0 text-left text-sm">
              <caption id={`${id}-tabla`} className="px-3 py-2 text-left font-medium">Datos de {titulo.toLowerCase()}</caption>
              <thead className="sticky top-0 bg-surface"><tr>
                <th scope="col" className="border-b border-border p-3">Grupo</th>
                {columnas.map((c) => <th key={c.nombre} scope="col" className="min-w-36 border-b border-border p-3 align-top">
                  {c.nombre}<span className="block text-xs font-normal text-text-2">{c.descripcion}</span>
                </th>)}
              </tr></thead>
              <tbody>{filas.map((fila) => <tr key={fila.grupo}>
                <th scope="row" className="sticky left-0 border-b border-border bg-surface p-3">{fila.grupo}</th>
                {columnas.map((c, i) => <td key={c.nombre} className="whitespace-nowrap border-b border-border p-3 tabular-nums">
                  {mostrar(valorVisible(fila, c, i), c)}
                </td>)}
              </tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function ContenidoBloque({ bloque, umbral }: { bloque: BloqueIndicadoresVista; umbral: number }) {
  const columnas = metricas[bloque.id];
  const columnasGraficos = bloque.id === "disciplina" ? columnas.slice(0, 5) : columnas;
  const indicePrincipal = bloque.id === "sueldos" ? 1 : 0;
  const ocultos = [bloque.resumen, ...bloque.tendencia, ...bloque.unidades, ...(bloque.categorias ?? [])].some((fila) => fila.protegido);
  return (
    <section className="space-y-4" aria-label={titulos[bloque.id]}>
      <h2 className="text-xl font-semibold">{titulos[bloque.id]}</h2>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {columnas.map((m, i) => {
          const actual = valorVisible(bloque.resumen, m, i);
          const anterior = bloque.anterior && valorVisible(bloque.anterior, m, i);
          const diferencia = actual == null || anterior == null ? null : actual - anterior;
          return <div key={m.nombre} className={caja}>
            <dt className="text-sm font-semibold">{m.nombre}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{mostrar(valorVisible(bloque.resumen, m, i), m)}</dd>
            <dd className="mt-1 text-xs text-text-2">{m.descripcion}</dd>
            {diferencia !== null && <dd className="mt-1 text-sm">Variación: {diferencia > 0 ? "+" : ""}
              {m.formato === "porcentaje" ? `${numero.format(diferencia)} pp` : mostrar(diferencia, m)}</dd>}
          </div>;
        })}
      </dl>
      {ocultos && <p className="rounded bg-soft-blue p-3 text-sm">
        Grupo demasiado chico para mostrar importes. Se requieren al menos {umbral} empleados distintos.
      </p>}
      <div className="grid gap-4 xl:grid-cols-2">
        <GraficoConTabla id={`${bloque.id}-tendencia`} titulo={`Evolución: ${columnas[indicePrincipal]!.nombre}`}
          indice={indicePrincipal} columnas={columnasGraficos} filas={bloque.tendencia} />
        <GraficoConTabla id={`${bloque.id}-unidad`} titulo="Comparación por unidad de negocio"
          indice={indicePrincipal} columnas={columnasGraficos} filas={bloque.unidades} />
      </div>
      {bloque.categorias && <GraficoConTabla id="sueldos-categoria" titulo="Sueldos por categoría"
        indice={7} columnas={columnas} filas={bloque.categorias} />}
      {bloque.riesgo && <section className={caja}>
        <h3 className="font-semibold">Empleados en riesgo</h3>
        {bloque.riesgo.length === 0 ? <p className="mt-2 text-sm">No hay empleados que alcancen el umbral.</p> :
          <ul className="mt-2 space-y-1 text-sm">{bloque.riesgo.map((e) => (
            <li key={`${e.id}-${e.unidad}`}>{e.nombre} · {e.unidad} · {e.sanciones} sanciones vigentes</li>
          ))}</ul>}
      </section>}
    </section>
  );
}

export function PantallaIndicadores({ datos, filtros, bloqueSolicitado, bloquesExportables = [] }: {
  datos: IndicadoresVista; filtros: FiltrosIndicadores; bloqueSolicitado?: string | string[];
  bloquesExportables?: BloqueIndicador[];
}) {
  const activo = datos.bloques.find((bloque) => bloque.id === bloqueSolicitado) ?? datos.bloques[0];
  const o = datos.opciones;
  const parametros = new URLSearchParams({ periodo: filtros.periodo, mes: filtros.mes });
  for (const nombre of ["unidad", "categoria", "formaPago", "tipo", "nivel"] as const) {
    if (filtros[nombre] !== null) parametros.set(nombre, String(filtros[nombre]));
  }
  const descarga = new URLSearchParams(parametros);
  if (activo) descarga.set("bloque", activo.id);
  return (
    <section className="space-y-6">
      <header><h1 className="text-3xl font-semibold">Indicadores</h1>
        <p className="mt-1 text-sm text-text-2">Compará períodos y unidades de negocio.</p></header>
      <form method="get" aria-label="Filtros de indicadores" className={`${caja} flex flex-wrap items-end gap-3 xl:sticky xl:top-16 xl:z-10`}>
        {activo && <input type="hidden" name="bloque" value={activo.id} />}
        <label className="grid gap-1 text-sm">Período
          <select name="periodo" defaultValue={filtros.periodo} className={control}>
            <option value="mes">Mes</option><option value="trimestre">Trimestre</option><option value="anio">Año</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Mes de referencia
          <MonthPicker name="mes" defaultValue={filtros.mes} required className={control} />
        </label>
        <Filtro nombre="unidad" etiqueta="Unidad de negocio" opciones={o.unidades} valor={filtros.unidad} />
        {!!o.categorias.length && <Filtro nombre="categoria" etiqueta="Categoría" opciones={o.categorias} valor={filtros.categoria} />}
        {!!o.formas.length && <Filtro nombre="formaPago" etiqueta="Forma de pago" opciones={o.formas} valor={filtros.formaPago} />}
        {!!o.niveles.length && <Filtro nombre="nivel" etiqueta="Nivel de sanción" opciones={o.niveles} valor={filtros.nivel} />}
        {!!o.tipos.length && <Filtro nombre="tipo" etiqueta="Tipo de falta" opciones={o.tipos} valor={filtros.tipo} />}
        <button type="submit" className={control}>Aplicar filtros</button>
        <Link href="/indicadores" className="px-2 py-3 text-sm text-purple underline">Restablecer</Link>
        {activo && bloquesExportables.includes(activo.id) &&
          <a href={`/indicadores/csv?${descarga}`} className="px-2 py-3 text-sm text-purple underline">Exportar CSV</a>}
      </form>
      <nav aria-label="Bloques de indicadores" className="flex flex-wrap gap-3">
        {datos.bloques.map(({ id }) => {
          const consulta = new URLSearchParams(parametros);
          consulta.set("bloque", id);
          return <Link key={id} href={`/indicadores?${consulta}`} aria-current={activo?.id === id ? "page" : undefined}
            className={`rounded border border-border px-4 py-2 text-sm ${activo?.id === id ? "bg-lavender font-semibold" : "bg-surface"}`}>
            {titulos[id]}
          </Link>;
        })}
      </nav>
      {activo && <ContenidoBloque bloque={activo} umbral={o.umbral} />}
    </section>
  );
}
