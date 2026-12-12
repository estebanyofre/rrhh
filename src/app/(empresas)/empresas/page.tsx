import { Building2, MailOpen } from "lucide-react";
import { crearContenedor } from "@/lib/container";
import { Alerta } from "@/components/ui/alerta";
import { etiquetaPerfil } from "@/components/layout/perfil";
import { aceptarInvitacion, elegirEmpresa, rechazarInvitacion } from "./acciones";

export const metadata = { title: "Elegir empresa" };
export const dynamic = "force-dynamic";

const ERRORES: Record<string, string> = {
  "AUT-SIN-MEMBRESIA": "No tenés una membresía activa en esa empresa.",
  "USR-SIN-INVITACION": "Esa invitación ya no está pendiente.",
  "USR-JEFE-SIN-UNIDAD": "La invitación quedó sin unidades asignadas; pedile a quien te invitó que la revise.",
};

/** UC-55/58 (TK-39): una sola empresa activa por sesión. */
export default async function ElegirEmpresaPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const parametros = await searchParams;
  const codigoError = Array.isArray(parametros.error) ? parametros.error[0] : parametros.error;
  const contenedor = crearContenedor();
  const usuario = await contenedor.sesion.actual();
  if (!usuario) return null;

  const membresias = await contenedor.identidad.misEmpresas(usuario);
  const activas = membresias.filter((m) => m.estado === "ACTIVA");
  const pendientes = membresias.filter((m) => m.estado === "PENDIENTE");

  return (
    <section aria-labelledby="titulo-empresas" className="space-y-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-text-3">Empresas</p>
        <h1 id="titulo-empresas" className="mt-1 text-3xl font-semibold">¿Con qué empresa trabajás?</h1>
        <p className="mt-2 text-sm text-text-2">
          Se trabaja sobre una sola empresa por vez: los datos de las demás no se ven en esta sesión.
        </p>
      </div>

      {codigoError && (
        <Alerta>{ERRORES[codigoError] ?? "No se pudo completar la operación."}</Alerta>
      )}

      {pendientes.length > 0 && (
        <section aria-labelledby="titulo-invitaciones" className="space-y-3">
          <h2 id="titulo-invitaciones" className="flex items-center gap-2 text-lg font-semibold">
            <MailOpen size={18} aria-hidden="true" className="text-purple" />
            Invitaciones pendientes
          </h2>
          <ul className="space-y-3">
            {pendientes.map((membresia) => (
              <li
                key={membresia.empresaId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-lavender bg-lavender/40 p-4"
              >
                <div>
                  <p className="font-semibold">{membresia.nombreFantasia ?? membresia.nombre}</p>
                  <p className="text-sm text-text-2">
                    Te invitaron como {etiquetaPerfil(membresia.perfil).toLowerCase()}.
                    {!membresia.empresaActiva && " La empresa está suspendida por ahora."}
                  </p>
                </div>
                <div className="flex gap-2">
                  <form action={rechazarInvitacion}>
                    <input type="hidden" name="empresaId" value={membresia.empresaId} />
                    <button
                      type="submit"
                      className="min-h-11 rounded-lg border border-border-control bg-surface px-4 text-sm font-medium transition-colors hover:bg-surface-2"
                    >
                      Rechazar
                    </button>
                  </form>
                  <form action={aceptarInvitacion}>
                    <input type="hidden" name="empresaId" value={membresia.empresaId} />
                    <button
                      type="submit"
                      disabled={!membresia.empresaActiva}
                      className="min-h-11 rounded-lg bg-dark px-4 text-sm font-medium text-white transition-opacity disabled:opacity-50"
                    >
                      Aceptar y entrar
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="titulo-tus-empresas" className="space-y-3">
        <h2 id="titulo-tus-empresas" className="flex items-center gap-2 text-lg font-semibold">
          <Building2 size={18} aria-hidden="true" className="text-purple" />
          Tus empresas
        </h2>
        {activas.length === 0 && pendientes.length === 0 && (
          <p className="rounded-[18px] border border-border bg-surface p-5 text-sm text-text-2">
            Todavía no tenés acceso a ninguna empresa. Pedile a quien administra los usuarios de tu
            empresa que te invite con este correo: {usuario.email}.
          </p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {activas.map((membresia) => (
            <li key={membresia.empresaId}>
              <form
                action={elegirEmpresa}
                className="flex h-full flex-col justify-between gap-4 rounded-[18px] border border-border bg-surface p-5"
              >
                <input type="hidden" name="empresaId" value={membresia.empresaId} />
                <div>
                  <p className="font-semibold">{membresia.nombreFantasia ?? membresia.nombre}</p>
                  <p className="mt-1 text-sm text-text-2">{etiquetaPerfil(membresia.perfil)}</p>
                  {!membresia.empresaActiva && (
                    <p className="mt-2 text-sm font-medium text-destructive">Empresa suspendida</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={!membresia.empresaActiva}
                  className="min-h-11 rounded-lg bg-dark px-4 text-sm font-medium text-white transition-opacity disabled:opacity-50"
                >
                  {usuario.empresaId === membresia.empresaId ? "Seguir acá" : "Entrar"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
