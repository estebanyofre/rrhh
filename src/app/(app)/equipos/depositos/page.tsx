import type { Metadata } from "next";
import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { ListaDepositos } from "@/components/entregas/ListaDepositos";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroSelect, FiltroTexto } from "@/components/ui/filtros";
import { buttonVariants } from "@/components/ui/button";
import { crearContenedor } from "@/lib/container";
import { desactivarDepositoDesdeListado } from "./acciones";

export const metadata: Metadata = { title: "Depósitos" };

/**
 * Depósitos y existencias (UC-47, UC-51): solo grillas y acciones.
 * Agregar y modificar llevan a pantallas propias; los movimientos se cargan
 * en su propia pantalla (/equipos/movimientos).
 */
export default async function DepositosPage({ searchParams }: PageProps<"/equipos/depositos">) {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:leer")) return <SinPermiso />;
  const parametros = await searchParams;
  const busqueda = typeof parametros.buscar === "string" ? parametros.buscar : "";
  const depositoTexto = typeof parametros.deposito === "string" ? parametros.deposito : "";
  const variante = typeof parametros.variante === "string" && parametros.variante !== "" ? parametros.variante : null;
  const depositoId = /^[1-9]\d*$/.test(depositoTexto) ? Number(depositoTexto) : null;

  const [depositos, articulos, existencias] = await Promise.all([
    equipos.consultarDepositos(actor),
    equipos.consultarArticulos(actor),
    equipos.consultarExistencias(actor, { busqueda, depositoId, varianteCodigo: variante }),
  ]);
  const totales = new Map<number, number>();
  for (const fila of existencias) {
    totales.set(fila.depositoId, (totales.get(fila.depositoId) ?? 0) + fila.cantidad);
  }
  const variantes = [...new Set(articulos.flatMap((a) => a.variantes.map((v) => v.codigo)))].sort();
  const puedeOperar = actor.permisos.has("equipos:operar");
  const puedeAdministrar = actor.permisos.has("equipos:administrar");
  const filtrado = Boolean(busqueda || depositoId !== null || variante);

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Depósitos"
        descripcion={`${depositos.length} ${depositos.length === 1 ? "depósito" : "depósitos"}`}
        accion={(
          <>
            {puedeOperar && (
              <Link href="/equipos/movimientos/nuevo" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
                Nuevo movimiento
              </Link>
            )}
            {puedeAdministrar && <BotonNuevo href="/equipos/depositos/nueva">Nuevo depósito</BotonNuevo>}
          </>
        )}
      />

      <ListaDepositos
        depositos={depositos}
        totales={totales}
        puedeAdministrar={puedeAdministrar}
        desactivar={desactivarDepositoDesdeListado}
      />

      <section aria-labelledby="existencias-titulo" className="space-y-4">
        <h2 id="existencias-titulo" className="text-lg font-semibold">Existencias por depósito, artículo y variante</h2>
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
            Sin existencias para mostrar. Cargá un movimiento de ingreso para empezar.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-surface">
            <table className="w-full text-left text-sm" aria-label="Existencias">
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
      </section>
    </section>
  );
}
