import type { Metadata } from "next";
import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { ListaSanciones } from "@/components/disciplina/ListaSanciones";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroSelect, FiltroTexto } from "@/components/ui/filtros";
import { crearContenedor } from "@/lib/container";
import { anularSancion } from "./acciones";

export const metadata: Metadata = { title: "Sanciones" };

export default async function SancionesPage({ searchParams }: PageProps<"/disciplina/sanciones">) {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("disciplina:leer")) return <SinPermiso />;
  const parametros = await searchParams;
  const { niveles, sanciones } = await disciplina.consultarSanciones(actor);
  const busqueda = typeof parametros.buscar === "string" ? parametros.buscar.trim() : "";
  const nivel = typeof parametros.nivel === "string" ? parametros.nivel : "";
  const estado = parametros.estado === "vigentes" || parametros.estado === "vencidas" || parametros.estado === "anuladas"
    ? parametros.estado
    : "";
  const texto = busqueda.toLocaleLowerCase("es-AR");
  const filtradas = sanciones.filter((sancion) => {
    const coincideTexto = !texto ||
      `${sancion.empleado} ${sancion.titulo} ${sancion.nivel}`.toLocaleLowerCase("es-AR").includes(texto);
    const coincideNivel = !nivel || sancion.nivel === nivel;
    const coincideEstado = !estado ||
      (estado === "vigentes" && sancion.estado === "VIGENTE") ||
      (estado === "vencidas" && sancion.estado === "VENCIDA") ||
      (estado === "anuladas" && sancion.estado === "ANULADA");
    return coincideTexto && coincideNivel && coincideEstado;
  });
  const filtrado = Boolean(busqueda || nivel || estado);
  const puedeAnular = actor.perfil === "RRHH" && actor.permisos.has("sanciones:anular");

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Sanciones"
        descripcion={`${filtradas.length} ${filtradas.length === 1 ? "sanción" : "sanciones"} · las anuladas no se borran`}
        accion={actor.permisos.has("sanciones:registrar")
          ? <BotonNuevo href="/disciplina/sanciones/nueva">Registrar sanción</BotonNuevo>
          : undefined}
      />

      <BarraFiltros accion="/disciplina/sanciones" filtrado={filtrado} limpiarHref="/disciplina/sanciones">
        <FiltroTexto id="buscar-sancion" etiqueta="Buscar por empleado, motivo o nivel" valor={busqueda}
          marcador="Ana Paz, impuntualidad…" />
        <FiltroSelect id="filtrar-nivel-sancion" name="nivel" etiqueta="Nivel" valor={nivel}
          opciones={niveles.map(({ nombre }) => ({ valor: nombre, etiqueta: nombre }))} />
        <FiltroSelect id="filtrar-estado-sancion" name="estado" etiqueta="Estado" valor={estado} opciones={[
          { valor: "vigentes", etiqueta: "Vigentes" },
          { valor: "vencidas", etiqueta: "Vencidas" },
          { valor: "anuladas", etiqueta: "Anuladas" },
        ]} />
      </BarraFiltros>

      {filtradas.length === 0 && filtrado ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          No hay sanciones que coincidan con la búsqueda y los filtros.{" "}
          <Link href="/disciplina/sanciones" className="text-purple underline">Limpiar filtros</Link>
        </p>
      ) : (
        <ListaSanciones sanciones={filtradas} puedeAnular={puedeAnular} anular={anularSancion} />
      )}
    </section>
  );
}
