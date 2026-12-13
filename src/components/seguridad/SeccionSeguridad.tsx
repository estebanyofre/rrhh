import Link from "next/link";
import { redirect } from "next/navigation";
import { Cable, ShieldCheck } from "lucide-react";
import { desactivarDobleFactor, iniciarActivacion, confirmarActivacion, regenerarCodigos, revocarDispositivo } from "@/app/(app)/miperfil/seguridad/acciones";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { AccionRegenerarCodigos, FormularioActivar } from "./FormulariosSeguridad";

const fecha = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: process.env.APP_TIMEZONE ?? "America/Argentina/Buenos_Aires",
});

function formatear(fechaIso: string | null): string {
  if (!fechaIso) return "Sin registro";
  const valor = new Date(fechaIso);
  return Number.isNaN(valor.getTime()) ? fechaIso : fecha.format(valor);
}

/**
 * Seguridad propia (TK-56, UC-65 a UC-70): activar el doble factor con la
 * app, regenerar los códigos de respaldo, administrar los dispositivos
 * recordados y desactivarlo. La misma sección se muestra en Mi perfil y,
 * para el super admin, en la plataforma.
 */
export async function SeccionSeguridad({ actor, avisoRespaldoUsado = false }: {
  readonly actor: ContextoUsuario;
  readonly avisoRespaldoUsado?: boolean;
}) {
  let estado: Awaited<ReturnType<ReturnType<typeof crearContenedor>["dobleFactor"]["consultar"]>>;
  try {
    estado = await crearContenedor().dobleFactor.consultar(actor);
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "AUT-SESION-PENDIENTE") {
      redirect("/login/verificar");
    }
    throw error;
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <ShieldCheck size={24} aria-hidden="true" className="text-purple" />
          Seguridad
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-2">
          Tu correo, tu contraseña y, si lo activás, el código de tu app autenticadora. El doble
          factor es propio de tu cuenta: vale para todas tus empresas.
        </p>
      </div>

      {avisoRespaldoUsado && (
        <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">
          Ingresaste con un código de respaldo. Si ya no tenés la app de antes, configurá de nuevo
          tu app autenticadora acá abajo y generá códigos de respaldo nuevos.
        </p>
      )}

      <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold">Doble factor</h2>
        {estado.tieneDobleFactor ? (
          <div className="space-y-4">
            <p role="status" className="text-sm text-green">El doble factor está activo en tu cuenta.</p>
            <p className="text-sm leading-relaxed text-text-2">
              Cada ingreso suma el código de tu app autenticadora, salvo en un dispositivo que
              hayas recordado.
            </p>
            <div className="flex flex-wrap gap-2">
              <AccionRegenerarCodigos accion={regenerarCodigos} />
              <BotonConfirmacion
                accion={desactivarDobleFactor}
                etiqueta="Desactivar el doble factor"
                titulo="Desactivar el doble factor"
                descripcion="Tu cuenta vuelve a pedir solo la contraseña. Tus códigos de respaldo y tus dispositivos recordados dejan de servir, y las sesiones ya verificadas vuelven a pedir el código la próxima vez que ingresen."
                etiquetaConfirmar="Sí, desactivar"
                variant="destructive"
                icono="anular"
              />
            </div>
          </div>
        ) : (
          <FormularioActivar accionIniciar={iniciarActivacion} accionConfirmar={confirmarActivacion} />
        )}
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold">Dispositivos recordados</h2>
        {estado.dispositivos.length === 0 ? (
          <p className="text-sm text-text-2">
            Todavía no recordaste ningún dispositivo. Al verificar un ingreso podés marcar
            «Recordar este dispositivo por 30 días» para no escribir el código en este equipo.
          </p>
        ) : (
          <ul className="divide-y divide-border" aria-label="Dispositivos recordados">
            {estado.dispositivos.map((dispositivo) => (
              <li key={dispositivo.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{dispositivo.nombre}</p>
                  <p className="text-sm text-text-2">
                    Recordado el {formatear(dispositivo.creadoEn)} · vence el {formatear(dispositivo.expiraEn)}
                    {" · "}último uso: {formatear(dispositivo.ultimoUso)}
                  </p>
                </div>
                <BotonConfirmacion
                  accion={revocarDispositivo}
                  etiqueta="Revocar"
                  titulo={`Revocar ${dispositivo.nombre}`}
                  descripcion="Este dispositivo vuelve a pedir el código de la app la próxima vez que ingrese. La sesión ya iniciada sigue abierta hasta que se cierre."
                  etiquetaConfirmar="Sí, revocar"
                  camposOcultos={{ dispositivo: String(dispositivo.id) }}
                  variant="outline"
                  icono="anular"
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {actor.empresaId !== null && !actor.esSuperAdmin && (
        <div className="space-y-3 rounded-lg border border-border bg-surface p-5">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Cable size={20} aria-hidden="true" className="text-purple" />
            Conexiones MCP
          </h2>
          <p className="text-sm leading-relaxed text-text-2">
            Tus herramientas externas pueden consultar el calendario de feriados con una
            conexión propia de solo lectura, sin tu contraseña.
          </p>
          <Link href="/miperfil/conexiones-mcp" className="text-sm font-medium text-purple underline">
            Gestionar mis conexiones MCP
          </Link>
        </div>
      )}
    </section>
  );
}
