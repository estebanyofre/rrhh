import { perfilesParaInvitar } from "@/application/identidad/InvitarUsuario";
import { FormularioInvitarUsuario } from "@/components/acceso/FormularioInvitarUsuario";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { ListaUsuarios } from "@/components/acceso/ListaUsuarios";
import { FormularioPerfilUsuario } from "@/components/acceso/FormularioPerfilUsuario";
import { FormularioEstadoUsuario } from "@/components/acceso/FormularioEstadoUsuario";
import { esUuid, uuidDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { enviarInvitacion, guardarEstado, guardarPerfil } from "./acciones";

export const metadata = { title: "Usuarios" };

export default async function UsuariosPage({ searchParams }: PageProps<"/administracion/usuarios">) {
  const { sesion, identidad } = crearContenedor();
  const operador = await sesion.actual();
  if (!operador) return <SinPermiso />;
  const perfiles = perfilesParaInvitar(operador);
  if (!perfiles.length) return <SinPermiso />;
  const [usuarios, unidades, legajos] = await Promise.all([
    identidad.listarUsuarios(operador),
    identidad.listarUnidadesParaInvitar(operador),
    identidad.listarLegajosParaInvitar(operador),
  ]);
  const parametros = await searchParams;
  const puedeEditar = operador.perfil === "ADMIN";
  const seleccionado = puedeEditar && usuarios.find((usuario) => usuario.id === parametros.editar);
  const asignadas = seleccionado && esUuid(seleccionado.id)
    ? await identidad.leerUnidadesAsignadas(operador, uuidDe<"Usuario">(seleccionado.id))
    : [];

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-[28px] font-semibold">Usuarios</h1>
      {parametros["perfil-actualizado"] === "1" && <p role="status">Perfil y alcance actualizados.</p>}
      {parametros["estado-actualizado"] === "1" && <p role="status">Estado del usuario actualizado.</p>}
      {seleccionado && (
        <div key={seleccionado.id} className="space-y-4">
          <FormularioPerfilUsuario usuario={seleccionado} perfiles={perfiles}
            unidades={unidades} asignadas={asignadas} accion={guardarPerfil} />
          <FormularioEstadoUsuario usuario={seleccionado} accion={guardarEstado} />
        </div>
      )}
      <ListaUsuarios usuarios={usuarios} puedeEditar={puedeEditar} />
      <div className="max-w-xl space-y-4 rounded-lg border bg-surface p-5 shadow-card sm:p-6">
        <h2 id="titulo-invitacion" className="text-xl font-semibold">Invitar usuario</h2>
        <p className="text-sm text-text-2">La persona recibirá un correo para crear su contraseña.</p>
        <FormularioInvitarUsuario accion={enviarInvitacion} perfiles={perfiles} unidades={unidades} legajos={legajos} />
      </div>
    </section>
  );
}
