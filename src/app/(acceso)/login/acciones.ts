"use server";

import { redirect } from "next/navigation";
import type { EstadoAcceso } from "@/components/acceso/tipos";
import { crearContenedor } from "@/lib/container";
import { destinoSeguro } from "./destino";

export async function iniciarSesion(_estado: EstadoAcceso, formData: FormData): Promise<EstadoAcceso> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const next = destinoSeguro(formData.get("next"));

  const resultado = await crearContenedor().autenticacion.iniciarSesion(email, password);
  switch (resultado.tipo) {
    case "datos":
      return { error: "Completá el correo y la contraseña.", campo: "general", email };
    case "credenciales":
      return { error: "El correo o la contraseña no son correctos.", campo: "general", email };
    case "sin-acceso":
      return {
        error: "Tu usuario está inactivo o no tiene acceso al sistema. Pedíselo a quien administra los usuarios.",
        campo: "general",
        email,
      };
    case "ok": {
      const usuario = resultado.usuario;
      // TK-56 (UC-66): con el doble factor activo se va a verificar el
      // código, conservando el destino elegido en el acceso.
      if (!usuario.sesionVerificada) redirect(`/login/verificar?next=${encodeURIComponent(next)}`);
      if (usuario.esSuperAdmin) redirect("/plataforma");
      if (usuario.empresaId === null) redirect("/empresas");
      redirect(next);
    }
  }
}
