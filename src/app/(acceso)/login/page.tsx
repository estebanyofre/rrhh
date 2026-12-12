import Link from "next/link";
import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { FormularioAcceso } from "@/components/acceso/FormularioAcceso";
import { IlustracionAcceso } from "@/components/acceso/IlustracionAcceso";
import { Alerta } from "@/components/ui/alerta";
import { crearContenedor } from "@/lib/container";
import { iniciarSesion } from "./acciones";
import { destinoSeguro } from "./destino";

export const metadata = {
  title: "Acceso",
};

// Depende de la sesión y de la base: nunca se prerenderiza.
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; motivo?: string | string[] }>;
}) {
  const parametros = await searchParams;
  const next = destinoSeguro(parametros.next);
  const motivo = parametros.motivo;

  const usuario = await crearContenedor().sesion.actual();
  if (usuario) {
    // TK-56: con el doble factor activo, primero se completa la verificación.
    if (!usuario.sesionVerificada) redirect(`/login/verificar?next=${encodeURIComponent(next)}`);
    // TK-39: el super admin va a plataforma; sin empresa activa, a elegirla.
    if (usuario.esSuperAdmin) redirect("/plataforma");
    if (usuario.empresaId === null) redirect("/empresas");
    redirect(next);
  }

  return (
    <main className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <section
        aria-label="Presentación"
        className="relative hidden flex-col justify-between overflow-hidden bg-dark p-10 text-on-dark lg:flex xl:p-14"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-[10px] bg-on-dark/10">
            <Users size={20} aria-hidden="true" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">RRHH</span>
        </div>

        <div className="max-w-md space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-lavender">Sistema interno</p>
            <h2 className="text-[34px] font-[650] leading-[1.15]">
              La gente y los números, en un solo lugar.
            </h2>
            <p className="text-sm leading-relaxed text-on-dark/75">
              Legajos, disciplina, vacaciones y liquidación. Cada persona ve solo lo que le corresponde.
            </p>
          </div>
          <IlustracionAcceso />
        </div>

      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <span className="flex size-9 items-center justify-center rounded-[10px] bg-lavender text-purple">
              <Users size={20} aria-hidden="true" />
            </span>
            <span className="text-[15px] font-semibold text-text">RRHH</span>
          </div>

          <h1 className="text-[28px] font-[650] leading-tight text-text">Acceso</h1>
          <p className="mt-2 text-sm leading-relaxed text-text-2">
            Ingresá con el correo y la contraseña que te dieron.
          </p>

          <div className="mt-6 space-y-3">
            {motivo === "inactivo" && (
              <Alerta>Tu usuario está inactivo. Si creés que es un error, hablá con quien administra los usuarios.</Alerta>
            )}
            {motivo === "clave-cambiada-sin-acceso" && (
              <Alerta>Tu contraseña se cambió, pero tu usuario no tiene acceso activo. Si creés que es un error, hablá con quien administra los usuarios.</Alerta>
            )}
          </div>

          <div className="mt-6">
            <FormularioAcceso accion={iniciarSesion} next={next} />
          </div>

          <p className="mt-4">
            <Link href="/auth/recuperar" className="text-sm text-purple underline">
              ¿Olvidaste tu contraseña?
            </Link>
          </p>

          <p className="mt-8 text-[13px] leading-relaxed text-text-3">
            Si te invitaron, abrí el enlace del correo para crear tu contraseña. Las cuentas las administra
            Recursos Humanos.
          </p>
        </div>
      </section>
    </main>
  );
}
