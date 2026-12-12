import { redirect } from "next/navigation";
import { SeccionSeguridad } from "@/components/seguridad/SeccionSeguridad";
import { crearContenedor } from "@/lib/container";

export const metadata = { title: "Seguridad de plataforma" };
export const dynamic = "force-dynamic";

/** UC-65 a UC-70 (TK-56): la seguridad propia del super admin. */
export default async function SeguridadPlataformaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await crearContenedor().sesion.actual();
  if (!actor?.esSuperAdmin) redirect("/plataforma");
  const parametros = await searchParams;
  return (
    <SeccionSeguridad
      actor={actor}
      avisoRespaldoUsado={parametros["codigo-respaldo"] === "usado"}
    />
  );
}
