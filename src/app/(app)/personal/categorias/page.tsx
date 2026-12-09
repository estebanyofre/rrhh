import type { Metadata } from "next";
import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { ListaCategorias } from "@/components/personal/ListaCategorias";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroSelect, FiltroTexto } from "@/components/ui/filtros";
import { crearContenedor } from "@/lib/container";
import { desactivarCategoriaDesdeListado } from "./acciones";

export const metadata: Metadata = { title: "Categorías" };

/** Listado de categorías (docs/05-diseno-de-interfaz.md, 5.3 y 6.5). */
export default async function CategoriasPage({ searchParams }: PageProps<"/personal/categorias">) {
  const { sesion, personal } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("categorias:administrar")) return <SinPermiso />;
  const parametros = await searchParams;
  const categorias = await personal.listarCategorias(usuario);
  const busqueda = typeof parametros.buscar === "string" ? parametros.buscar.trim() : "";
  const modalidad = parametros.modalidad === "MENSUAL" || parametros.modalidad === "HORARIA" ? parametros.modalidad : "";
  const estado = parametros.estado === "activas" || parametros.estado === "inactivas" ? parametros.estado : "";
  const texto = busqueda.toLocaleLowerCase("es-AR");
  const filtradas = categorias.filter((categoria) => {
    const coincideTexto = !texto || `${categoria.codigo} ${categoria.nombre}`.toLocaleLowerCase("es-AR").includes(texto);
    const coincideModalidad = !modalidad || categoria.modalidad === modalidad;
    const coincideEstado = !estado || (estado === "activas" ? categoria.activa : !categoria.activa);
    return coincideTexto && coincideModalidad && coincideEstado;
  });
  const filtrado = Boolean(busqueda || modalidad || estado);

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Categorías"
        descripcion={`${filtradas.length} ${filtradas.length === 1 ? "categoría" : "categorías"}`}
        accion={<BotonNuevo href="/personal/categorias/nueva">Nueva categoría</BotonNuevo>}
      />

      <BarraFiltros accion="/personal/categorias" filtrado={filtrado} limpiarHref="/personal/categorias">
        <FiltroTexto id="buscar-categoria" etiqueta="Buscar por código o nombre" valor={busqueda}
          marcador="ADM, Administrativo…" />
        <FiltroSelect id="filtrar-modalidad-categoria" name="modalidad" etiqueta="Modalidad" valor={modalidad} opciones={[
          { valor: "MENSUAL", etiqueta: "Mensual" },
          { valor: "HORARIA", etiqueta: "Por hora" },
        ]} />
        <FiltroSelect id="filtrar-estado-categoria" name="estado" etiqueta="Estado" valor={estado} opciones={[
          { valor: "activas", etiqueta: "Activas" },
          { valor: "inactivas", etiqueta: "Inactivas" },
        ]} />
      </BarraFiltros>

      {filtradas.length === 0 && filtrado ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          No hay categorías que coincidan con la búsqueda y los filtros.{" "}
          <Link href="/personal/categorias" className="text-purple underline">Limpiar filtros</Link>
        </p>
      ) : (
        <ListaCategorias categorias={filtradas} desactivar={desactivarCategoriaDesdeListado} />
      )}
    </section>
  );
}
