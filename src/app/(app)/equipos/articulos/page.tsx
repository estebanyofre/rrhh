import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroTexto } from "@/components/ui/filtros";
import { FormularioArticulo, FormularioEquipo } from "@/components/entregas/FormularioCatalogo";
import { crearContenedor } from "@/lib/container";
import { guardarArticulo, registrarEquipo } from "./acciones";

export const metadata: Metadata = { title: "Artículos y equipos" };

/** Catálogo de artículos y búsqueda de equipos identificados (UC-47, UC-51). */
export default async function ArticulosPage({ searchParams }: PageProps<"/equipos/articulos">) {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:leer")) return <SinPermiso />;
  const parametros = await searchParams;
  const busqueda = typeof parametros.buscar === "string" ? parametros.buscar : "";
  const [depositos, articulos, encontrados] = await Promise.all([
    equipos.consultarDepositos(actor),
    equipos.consultarArticulos(actor),
    equipos.buscarEquipos(actor, busqueda),
  ]);
  const puedeAdministrar = actor.permisos.has("equipos:administrar");

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado titulo="Artículos y equipos" descripcion="Catálogo, variantes y unidades identificadas" />

      <BarraFiltros accion="/equipos/articulos" filtrado={Boolean(busqueda)} limpiarHref="/equipos/articulos">
        <FiltroTexto id="buscar-equipo" etiqueta="Buscar equipo" valor={busqueda}
          marcador="Código, serie, IMEI, patente o legajo…" />
      </BarraFiltros>

      <section aria-labelledby="equipos-titulo" className="space-y-3 rounded-lg border bg-surface p-5">
        <h2 id="equipos-titulo" className="font-semibold">Equipos identificados</h2>
        {encontrados.length === 0 ? (
          <p className="text-sm text-text-2">Sin equipos que coincidan con la búsqueda.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {encontrados.map((equipo) => (
              <li key={equipo.id} className="flex flex-wrap gap-x-3 rounded-md border p-3">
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

      <section aria-labelledby="catalogo-titulo" className="space-y-3 rounded-lg border bg-surface p-5">
        <h2 id="catalogo-titulo" className="font-semibold">Catálogo de artículos</h2>
        {articulos.length === 0 ? <p className="text-sm text-text-2">Todavía no hay artículos cargados.</p> : (
          <ul className="space-y-2 text-sm">
            {articulos.map((articulo) => (
              <li key={articulo.id} className="flex flex-wrap gap-x-3 rounded-md border p-3">
                <span className="font-medium">{articulo.nombre}</span>
                <span className="text-text-2">{articulo.codigo}</span>
                <span>{articulo.unidadMedida === "PARES" ? "Pares" : "Unidades"}</span>
                <span className="text-text-2">
                  {articulo.seguimiento === "UNIDAD" ? "Por unidad" : "Por cantidad"}
                  {articulo.requiereDevolucion ? " · con devolución" : " · definitiva"}
                  {articulo.renovacionMeses ? ` · renueva cada ${articulo.renovacionMeses} meses` : " · sin plazo"}
                  {articulo.variantes.length > 0 ? ` · ${articulo.variantes.map((v) => v.codigo).join(", ")}` : ""}
                  {!articulo.activo ? " · inactivo" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {puedeAdministrar && <FormularioArticulo accion={guardarArticulo} />}
      {puedeAdministrar && <FormularioEquipo accion={registrarEquipo} articulos={articulos} depositos={depositos} />}
    </section>
  );
}
