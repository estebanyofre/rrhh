import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroSelect, FiltroTexto } from "@/components/ui/filtros";
import { FormularioDeposito } from "@/components/entregas/FormularioCatalogo";
import { FormularioStock } from "@/components/entregas/FormularioStock";
import { textoDeISO, hoyTexto } from "@/components/entregas/fechas";
import { crearContenedor } from "@/lib/container";
import { crearDeposito, moverStock } from "./acciones";

export const metadata: Metadata = { title: "Depósitos" };

/** Existencias por depósito, artículo y variante, con movimientos (UC-48, UC-51). */
export default async function DepositosPage({ searchParams }: PageProps<"/equipos/depositos">) {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:leer")) return <SinPermiso />;
  const parametros = await searchParams;
  const busqueda = typeof parametros.buscar === "string" ? parametros.buscar : "";
  const depositoTexto = typeof parametros.deposito === "string" ? parametros.deposito : "";
  const variante = typeof parametros.variante === "string" && parametros.variante !== "" ? parametros.variante : null;
  const depositoId = /^[1-9]\d*$/.test(depositoTexto) ? Number(depositoTexto) : null;

  const [depositos, articulos, existencias, movimientos] = await Promise.all([
    equipos.consultarDepositos(actor),
    equipos.consultarArticulos(actor),
    equipos.consultarExistencias(actor, { busqueda, depositoId, varianteCodigo: variante }),
    equipos.consultarMovimientos(actor),
  ]);
  const variantes = [...new Set(articulos.flatMap((a) => a.variantes.map((v) => v.codigo)))].sort();
  const puedeOperar = actor.permisos.has("equipos:operar");
  const puedeAdministrar = actor.permisos.has("equipos:administrar");
  const filtrado = Boolean(busqueda || depositoId !== null || variante);

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Depósitos"
        descripcion={`${existencias.length} ${existencias.length === 1 ? "existencia" : "existencias"} por depósito, artículo y variante`}
      />
      <BarraFiltros accion="/equipos/depositos" filtrado={filtrado} limpiarHref="/equipos/depositos">
        <FiltroTexto id="buscar-articulo" etiqueta="Buscar artículo" valor={busqueda} marcador="Botines, remera…" />
        <FiltroSelect id="filtrar-deposito" name="deposito" etiqueta="Depósito" valor={depositoTexto} opciones={[
          ...depositos.map((d) => ({ valor: String(d.id), etiqueta: d.nombre })),
        ]} />
        <FiltroSelect id="filtrar-variante" name="variante" etiqueta="Talle o número" valor={variante ?? ""} opciones={[
          ...variantes.map((v) => ({ valor: v, etiqueta: v })),
        ]} />
      </BarraFiltros>

      {existencias.length === 0 ? (
        <p className="rounded-lg border bg-surface p-5 text-sm text-text-2">
          Sin existencias para mostrar. Cargá un ingreso de stock para empezar.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-text-2">
                <th className="px-4 py-3 font-medium">Artículo</th>
                <th className="px-4 py-3 font-medium">Variante</th>
                <th className="px-4 py-3 font-medium">Depósito</th>
                <th className="px-4 py-3 font-medium">Saldo</th>
                <th className="px-4 py-3 font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {existencias.map((fila, i) => (
                <tr key={`${fila.depositoId}-${fila.articuloId}-${fila.varianteCodigo ?? ""}-${i}`} className="border-b last:border-0">
                  <td className="px-4 py-3 font-medium">{fila.articuloNombre}</td>
                  <td className="px-4 py-3">{fila.varianteCodigo ?? "—"}</td>
                  <td className="px-4 py-3">{fila.depositoNombre}</td>
                  <td className="px-4 py-3">{fila.cantidad} {fila.unidadMedida === "PARES" ? "pares" : ""}</td>
                  <td className="px-4 py-3">{fila.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {puedeOperar && <FormularioStock accion={moverStock} depositos={depositos} articulos={articulos} fechaHoy={hoyTexto()} />}
      {puedeAdministrar && <FormularioDeposito accion={crearDeposito} />}

      <section aria-labelledby="movimientos-titulo" className="space-y-3 rounded-lg border bg-surface p-5">
        <h2 id="movimientos-titulo" className="font-semibold">Movimientos recientes</h2>
        {movimientos.length === 0 ? <p className="text-sm text-text-2">Todavía no hay movimientos.</p> : (
          <ul className="space-y-2 text-sm">
            {movimientos.map((m) => (
              <li key={m.id} className="flex flex-wrap gap-x-3">
                <time dateTime={m.fecha}>{textoDeISO(m.fecha)}</time>
                <span className="capitalize">{m.tipo.toLowerCase().replaceAll("_", " ")}</span>
                <span>{m.cantidadDelta > 0 ? `+${m.cantidadDelta}` : m.cantidadDelta}</span>
                <span>{m.articuloNombre}{m.varianteCodigo ? ` ${m.varianteCodigo}` : ""}</span>
                <span className="text-text-2">{m.depositoNombre}{m.motivo ? ` · ${m.motivo}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
