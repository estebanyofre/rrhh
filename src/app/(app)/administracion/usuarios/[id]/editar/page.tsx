import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { perfilesParaInvitar } from "@/application/identidad/InvitarUsuario";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioPerfilUsuario } from "@/components/acceso/FormularioPerfilUsuario";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { esUuid, uuidDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarPerfil } from "../../acciones";

export const metadata: Metadata = { title: "Editar usuario" };

export default async function EditarUsuarioPage({ params }: PageProps<"/administracion/usuarios/[id]/editar">) {
  const { sesion, identidad } = crearContenedor();
  const operador = await sesion.actual();
  if (!operador || operador.perfil !== "ADMIN") return <SinPermiso />;
  const perfiles = perfilesParaInvitar(operador);
  if (!perfiles.length) return <SinPermiso />;

  const { id } = await params;
  if (!esUuid(id)) notFound();
  const [usuarios, unidades] = await Promise.all([
    identidad.listarUsuarios(operador),
    identidad.listarUnidadesParaInvitar(operador),
  ]);
  const usuario = usuarios.find((candidato) => candidato.id === id);
  if (!usuario) notFound();
  const asignadas = await identidad.leerUnidadesAsignadas(operador, uuidDe<"Usuario">(id));

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/administracion/usuarios" className="text-sm text-purple underline">Volver a usuarios</Link>
      <EncabezadoListado
        titulo="Editar usuario"
        descripcion={`${usuario.nombre} · ${usuario.email}. El estado se cambia desde el listado.`}
      />
      <FormularioPerfilUsuario usuario={usuario} perfiles={perfiles} unidades={unidades}
        asignadas={asignadas} accion={guardarPerfil} />
    </section>
  );
}
