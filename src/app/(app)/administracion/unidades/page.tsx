import type { Metadata } from "next";
import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { SesionRequerida } from "@/components/acceso/SesionRequerida";
import { ListaUnidades } from "@/components/organizacion/ListaUnidades";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroSelect, FiltroTexto } from "@/components/ui/filtros";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";
import { guardarDesactivacionUnidad } from "./acciones";

export const metadata: Metadata = {
  title: "Unidades de negocio",
};

// Toda la aplicación es privada: el contenido depende del usuario que pregunta.
// Sin esto, el build podría prerenderizar el estado "sin sesión" y servirlo a todos.
export const dynamic = "force-dynamic";

/**
 * Listado de unidades de negocio (docs/05-diseno-de-interfaz.md, 5.3 y 6.11).
 * Filtros por texto y estado; alta y edición en pantallas propias.
 */
export default async function UnidadesPage({ searchParams }: Partial<PageProps<"/administracion/unidades">> = {}) {
  const { sesion, organizacion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario) return <SesionRequerida />;

  const unidades = await organizacion.listarUnidades(usuario).catch((error: unknown) => {
    if (error instanceof DomainError && error.codigo === "AUT-SIN-PERMISO") return null;
    throw error;
  });
  if (unidades === null) return <SinPermiso />;

  const parametros = await searchParams;
  const busqueda = typeof parametros?.buscar === "string" ? parametros.buscar.trim() : "";
  const estado = parametros?.estado === "activas" || parametros?.estado === "inactivas" ? parametros.estado : "";
  const texto = busqueda.toLocaleLowerCase("es-AR");
  const filtradas = unidades.filter((unidad) => {
    const coincideTexto = !texto || `${unidad.codigo} ${unidad.nombre}`.toLocaleLowerCase("es-AR").includes(texto);
    const coincideEstado = !estado || (estado === "activas" ? unidad.activa : !unidad.activa);
    return coincideTexto && coincideEstado;
  });
  const filtrado = Boolean(busqueda || estado);
  const activas = filtradas.filter((unidad) => unidad.activa).length;
  const alcance = usuario.alcance;
  const editables = unidades.filter(({ id }) => alcance.tipo === "TODAS" || alcance.unidades.some((unidad) => unidad === id));

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Unidades de negocio"
        descripcion={`${filtradas.length} ${filtradas.length === 1 ? "unidad" : "unidades"} · ${activas} ${activas === 1 ? "activa" : "activas"}`}
        accion={<BotonNuevo href="/administracion/unidades/nueva">Nueva unidad</BotonNuevo>}
      />

      {parametros?.creada === "1" && <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Unidad de negocio creada.</p>}
      {parametros?.editada === "1" && <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Nombre de la unidad actualizado.</p>}
      {parametros?.desactivada === "1" && <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Unidad de negocio desactivada.</p>}

      <BarraFiltros accion="/administracion/unidades" filtrado={filtrado} limpiarHref="/administracion/unidades">
        <FiltroTexto id="buscar-unidad" etiqueta="Buscar por código o nombre" valor={busqueda} marcador="ADM, Administración…" />
        <FiltroSelect id="filtrar-estado-unidad" name="estado" etiqueta="Estado" valor={estado} opciones={[
          { valor: "activas", etiqueta: "Activas" },
          { valor: "inactivas", etiqueta: "Inactivas" },
        ]} />
      </BarraFiltros>

      {filtradas.length === 0 && filtrado ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          No hay unidades que coincidan con la búsqueda y los filtros.{" "}
          <Link href="/administracion/unidades" className="text-purple underline">Limpiar filtros</Link>
        </p>
      ) : (
        <ListaUnidades
          unidades={filtradas}
          editables={new Set(editables.map(({ id }) => id))}
          desactivar={guardarDesactivacionUnidad}
        />
      )}
    </div>
  );
}
