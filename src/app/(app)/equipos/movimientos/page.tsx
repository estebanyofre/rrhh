import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { textoDeISO } from "@/components/entregas/fechas";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";

export const metadata: Metadata = { title: "Movimientos de stock" };

/**
 * Libro de movimientos de stock (UC-48, RN-EQU-11): solo lectura. Los
 * movimientos no se editan ni se borran; una corrección es un ajuste nuevo
 * con motivo. El alta vive en su propia pantalla.
 */
export default async function MovimientosPage() {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:leer")) return <SinPermiso />;
  const movimientos = await equipos.consultarMovimientos(actor);
  const puedeOperar = actor.permisos.has("equipos:operar");

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Movimientos de stock"
        descripcion="Ingresos, ajustes, traslados, entregas y devoluciones. Para corregir un saldo se carga un ajuste con motivo."
        accion={puedeOperar ? <BotonNuevo href="/equipos/movimientos/nuevo">Nuevo movimiento</BotonNuevo> : undefined}
      />
      {movimientos.length === 0 ? (
        <p className="rounded-lg border bg-surface p-5 text-sm text-text-2">Todavía no hay movimientos registrados.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-surface">
          <table className="w-full text-left text-sm" aria-label="Movimientos de stock">
            <thead>
              <tr className="border-b text-text-2">
                <th className="px-4 py-3 font-medium">Fecha</th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Artículo</th>
                <th className="px-4 py-3 font-medium">Depósito</th>
                <th className="px-4 py-3 font-medium">Cantidad</th>
                <th className="px-4 py-3 font-medium">Motivo</th>
              </tr>
            </thead>
            <tbody>
              {movimientos.map((m) => (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="px-4 py-3"><time dateTime={m.fecha}>{textoDeISO(m.fecha)}</time></td>
                  <td className="px-4 py-3 capitalize">{m.tipo.toLowerCase().replaceAll("_", " ")}</td>
                  <td className="px-4 py-3">{m.articuloNombre}{m.varianteCodigo ? ` ${m.varianteCodigo}` : ""}</td>
                  <td className="px-4 py-3">{m.depositoNombre}</td>
                  <td className="px-4 py-3">{m.cantidadDelta > 0 ? `+${m.cantidadDelta}` : m.cantidadDelta}</td>
                  <td className="px-4 py-3 text-text-2">{m.motivo ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
