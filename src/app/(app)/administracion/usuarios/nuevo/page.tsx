import Link from "next/link";
import type { Metadata } from "next";
import { perfilesParaInvitar } from "@/application/identidad/InvitarUsuario";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioInvitarUsuario } from "@/components/acceso/FormularioInvitarUsuario";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { enviarInvitacion } from "../acciones";

export const metadata: Metadata = { title: "Invitar usuario" };

export default async function NuevoUsuarioPage() {
  const { sesion, identidad } = crearContenedor();
  const operador = await sesion.actual();
  if (!operador) return <SinPermiso />;
  const perfiles = perfilesParaInvitar(operador);
  if (!perfiles.length) return <SinPermiso />;
  const [unidades, legajos] = await Promise.all([
    identidad.listarUnidadesParaInvitar(operador),
    identidad.listarLegajosParaInvitar(operador),
  ]);

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/administracion/usuarios" className="text-sm text-purple underline">Volver a usuarios</Link>
      <EncabezadoListado
        titulo="Invitar usuario"
        descripcion="Podés enviar la invitación por correo o generar un enlace de un solo uso para compartirlo a mano. El perfil y el alcance se pueden cambiar después."
      />
      <FormularioInvitarUsuario accion={enviarInvitacion} perfiles={perfiles} unidades={unidades} legajos={legajos} />
    </section>
  );
}
