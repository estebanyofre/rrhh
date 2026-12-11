import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { ListaArticulos } from "@/components/entregas/ListaArticulos";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroTexto } from "@/components/ui/filtros";
import { crearContenedor } from "@/lib/container";
import { desactivarArticuloDesdeListado } from "./acciones";

export const metadata: Metadata = { title: "Artículos y equipos" };

/**
 * Catálogo y equipos identificados (UC-47, UC-51): solo grillas y acciones.
 * Agregar y modificar llevan a pantallas propias.
 */
export default async function ArticulosPage({ searchParams }: PageProps<"/equipos/articulos">) {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:leer")) return <SinPermiso />;
  const parametros = await searchParams;
  const busqueda = typeof parametros.buscar === "string" ? parametros.buscar : "";
  const [articulos, encontrados] = await Promise.all([
    equipos.consultarArticulos(actor),
    equipos.buscarEquipos(actor, busqueda),
  ]);
  const puedeAdministrar = actor.permisos.has("equipos:administrar");

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Artículos y equipos"
        descripcion="Catálogo, variantes y unidades identificadas"
        accion={puedeAdministrar ? (
          <>
            <BotonNuevo href="/equipos/articulos/equipos/nuevo">Nuevo equipo</BotonNuevo>
            <BotonNuevo href="/equipos/articulos/nuevo">Nuevo artículo</BotonNuevo>
          </>
        ) : undefined}
      />

      <ListaArticulos articulos={articulos} puedeAdministrar={puedeAdministrar} desactivar={desactivarArticuloDesdeListado} />

      <section aria-labelledby="equipos-titulo" className="space-y-4">
        <h2 id="equipos-titulo" className="text-lg font-semibold">Equipos identificados</h2>
        <BarraFiltros accion="/equipos/articulos" filtrado={Boolean(busqueda)} limpiarHref="/equipos/articulos">
          <FiltroTexto id="buscar-equipo" etiqueta="Buscar equipo" valor={busqueda}
            marcador="Código, serie, IMEI, patente o legajo…" />
        </BarraFiltros>
        {encontrados.length === 0 ? (
          <p className="text-sm text-text-2">Sin equipos que coincidan con la búsqueda.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {encontrados.map((equipo) => (
              <li key={equipo.id} className="flex flex-wrap gap-x-3 rounded-md border bg-surface p-3">
                <span className="font-medium">{equipo.codigoInterno}</span>
                <span>{equipo.articuloNombre}</span>
                {equipo.detalle && <span className="text-text-2">{equipo.detalle}</span>}
                <span className="text-text-2 capitalize">{equipo.estado.toLowerCase()}</span>
                <span className="text-text-2">{equipo.depositoNombre}</span>
                {equipo.estado === "ASIGNADO" && equipo.empleadoNombre && (
                  <span>Asignado a {equipo.empleadoNombre} (legajo {equipo.empleadoLegajo})</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
