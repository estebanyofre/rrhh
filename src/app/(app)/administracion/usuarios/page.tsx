import type { Metadata } from "next";
import Link from "next/link";
import { perfilesParaInvitar } from "@/application/identidad/InvitarUsuario";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { ListaUsuarios } from "@/components/acceso/ListaUsuarios";
import { ETIQUETA_PERFIL } from "@/components/layout/perfil";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroSelect, FiltroTexto } from "@/components/ui/filtros";
import { crearContenedor } from "@/lib/container";
import { generarEnlaceRecuperacion, guardarEstado, restablecerDobleFactor } from "./acciones";

export const metadata: Metadata = { title: "Usuarios" };

/** Listado de usuarios (docs/05-diseno-de-interfaz.md, 5.3 y 6.11). */
export default async function UsuariosPage({ searchParams }: PageProps<"/administracion/usuarios">) {
  const { sesion, identidad } = crearContenedor();
  const operador = await sesion.actual();
  if (!operador) return <SinPermiso />;
  const perfiles = perfilesParaInvitar(operador);
  if (!perfiles.length) return <SinPermiso />;

  const parametros = await searchParams;
  const usuarios = await identidad.listarUsuarios(operador);
  const busqueda = typeof parametros.buscar === "string" ? parametros.buscar.trim() : "";
  const perfil = typeof parametros.perfil === "string" && parametros.perfil in ETIQUETA_PERFIL
    ? parametros.perfil
    : "";
  const estado = parametros.estado === "activos" || parametros.estado === "inactivos" ? parametros.estado : "";
  const texto = busqueda.toLocaleLowerCase("es-AR");
  const filtrados = usuarios.filter((usuario) => {
    const coincideTexto = !texto || `${usuario.nombre} ${usuario.email}`.toLocaleLowerCase("es-AR").includes(texto);
    const coincidePerfil = !perfil || usuario.perfil === perfil;
    const coincideEstado = !estado || (estado === "activos" ? usuario.activo : !usuario.activo);
    return coincideTexto && coincidePerfil && coincideEstado;
  });
  const filtrado = Boolean(busqueda || perfil || estado);
  const puedeEditar = operador.perfil === "ADMIN";

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Usuarios"
        descripcion={`${filtrados.length} ${filtrados.length === 1 ? "usuario" : "usuarios"}`}
        accion={<BotonNuevo href="/administracion/usuarios/nuevo">Invitar usuario</BotonNuevo>}
      />

      {parametros["perfil-actualizado"] === "1" && (
        <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Perfil y alcance actualizados.</p>
      )}
      {parametros["estado-actualizado"] === "1" && (
        <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Estado del usuario actualizado.</p>
      )}

      <BarraFiltros accion="/administracion/usuarios" filtrado={filtrado} limpiarHref="/administracion/usuarios">
        <FiltroTexto id="buscar-usuario" etiqueta="Buscar por nombre o correo" valor={busqueda}
          marcador="Ana Paz, ana@…" />
        <FiltroSelect id="filtrar-perfil-usuario" name="perfil" etiqueta="Perfil" valor={perfil}
          opciones={Object.entries(ETIQUETA_PERFIL).map(([valor, etiqueta]) => ({ valor, etiqueta }))} />
        <FiltroSelect id="filtrar-estado-usuario" name="estado" etiqueta="Estado" valor={estado} opciones={[
          { valor: "activos", etiqueta: "Activos" },
          { valor: "inactivos", etiqueta: "Inactivos" },
        ]} />
      </BarraFiltros>

      {filtrados.length === 0 && filtrado ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          No hay usuarios que coincidan con la búsqueda y los filtros.{" "}
          <Link href="/administracion/usuarios" className="text-purple underline">Limpiar filtros</Link>
        </p>
      ) : (
        <ListaUsuarios
          usuarios={filtrados}
          puedeEditar={puedeEditar}
          accionEstado={puedeEditar ? guardarEstado : undefined}
          puedeRestablecer={perfiles.length > 0}
          accionRecuperacion={generarEnlaceRecuperacion}
          accionRestablecerDobleFactor={restablecerDobleFactor}
        />
      )}
    </section>
  );
}
