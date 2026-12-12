import Link from "next/link";
import { FormularioInvitacion } from "@/components/acceso/FormularioInvitacion";
import { aceptarInvitacion } from "./acciones";

export const metadata = {
  title: "Aceptar invitación",
  referrer: "no-referrer",
};

export default async function AceptarInvitacionPage({ searchParams }: PageProps<"/auth/aceptar">) {
  const { token_hash: token, type } = await searchParams;
  const tipo = type === "recovery" ? "recovery" : "invite";
  const esRecuperacion = tipo === "recovery";
  return (
    <main className="grid min-h-svh place-items-center px-6 py-12">
      <section className="w-full max-w-sm space-y-5 rounded-lg border bg-surface p-6 shadow-card">
        <h1 className="text-2xl font-semibold">{esRecuperacion ? "Restablecer contraseña" : "Aceptar invitación"}</h1>
        {typeof token === "string" && token ? (
          <FormularioInvitacion
            accion={aceptarInvitacion.bind(null, token, tipo)}
            textoBoton={esRecuperacion ? "Restablecer contraseña" : "Aceptar invitación"}
          />
        ) : (
          <p className="text-sm text-text-2">
            {esRecuperacion
              ? "El enlace está incompleto. Pedí uno nuevo desde «¿Olvidaste tu contraseña?»."
              : "El enlace está incompleto. Pedí una nueva invitación."}
          </p>
        )}
        <Link href="/login" className="text-sm text-purple underline">Volver al acceso</Link>
      </section>
    </main>
  );
}
