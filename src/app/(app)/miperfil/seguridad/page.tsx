import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SeccionSeguridad } from "@/components/seguridad/SeccionSeguridad";
import { crearContenedor } from "@/lib/container";

export const metadata: Metadata = { title: "Seguridad" };

/** UC-65 a UC-70 (TK-56): la seguridad propia, dentro de Mi perfil. */
export default async function SeguridadPage({ searchParams }: PageProps<"/miperfil/seguridad">) {
  const actor = await crearContenedor().sesion.actual();
  if (!actor) redirect("/login");
  const parametros = await searchParams;
  return (
    <SeccionSeguridad
      actor={actor}
      avisoRespaldoUsado={parametros["codigo-respaldo"] === "usado"}
    />
  );
}
