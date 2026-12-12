import { redirect } from "next/navigation";
import { FormularioVerificarDobleFactor } from "@/components/acceso/FormularioVerificarDobleFactor";
import { crearContenedor } from "@/lib/container";
import { cerrarSesion } from "@/app/(app)/acciones";
import { destinoSeguro } from "../destino";
import { usarCodigoRespaldoDobleFactor, verificarCodigoDobleFactor } from "./acciones";

export const metadata = {
  title: "Verificar el acceso",
  referrer: "no-referrer",
};

// Depende de la sesión: nunca se prerenderiza.
export const dynamic = "force-dynamic";

/**
 * UC-66/UC-67 (TK-56): pantalla de la sesión pendiente del doble factor. Si
 * la sesión ya está verificada (o el dispositivo recordado la verificó al
 * cargar el contexto), sigue al destino elegido en el acceso.
 */
export default async function VerificarDobleFactorPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const parametros = await searchParams;
  const next = destinoSeguro(parametros.next);
  const usuario = await crearContenedor().sesion.actual();
  if (!usuario) redirect("/login?next=%2Flogin%2Fverificar");
  if (usuario.sesionVerificada) {
    if (usuario.esSuperAdmin) redirect("/plataforma");
    if (usuario.empresaId === null) redirect("/empresas");
    redirect(next);
  }

  return (
    <main className="grid min-h-svh place-items-center px-6 py-12">
      <section className="w-full max-w-sm space-y-5 rounded-lg border bg-surface p-6 shadow-card">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">Verificá tu acceso</h1>
          <p className="text-sm leading-relaxed text-text-2">
            Ingresaste con tu contraseña. Ahora confirmá con el código de tu app autenticadora
            ({usuario.email}).
          </p>
        </div>
        <FormularioVerificarDobleFactor
          accionCodigo={verificarCodigoDobleFactor}
          accionRespaldo={usarCodigoRespaldoDobleFactor}
          next={next}
        />
        <form action={cerrarSesion}>
          <button type="submit" className="text-sm text-purple underline">
            Cerrar sesión
          </button>
        </form>
      </section>
    </main>
  );
}
