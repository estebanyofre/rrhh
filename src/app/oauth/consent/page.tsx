import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cable } from "lucide-react";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Alerta } from "@/components/ui/alerta";
import {
  alcancesVisibles,
  cargarDetallesConsentimiento,
  datosConexionDesdeCliente,
  esAuthorizationIdValido,
  PERMISO_PILOTO_CONSENTIMIENTO,
  type CodigoErrorConsentimiento,
} from "@/application/shared/FlujoConsentimientoOAuth";
import { crearContenedor } from "@/lib/container";
import { aprobarAutorizacion, rechazarAutorizacion } from "./acciones";

export const metadata: Metadata = {
  title: "Autorizar aplicación",
  referrer: "no-referrer",
};

// Depende de la sesión y de los detalles oficiales: nunca se prerenderiza.
export const dynamic = "force-dynamic";

/**
 * TK-85 · consentimiento OAuth del piloto MCP de solo lectura.
 *
 * Supabase Auth redirige acá con `?authorization_id=…`. Sin sesión, el
 * proxy manda a `/login?next=/oauth/consent?…` y el login (con su paso por
 * el doble factor) vuelve a este destino interno seguro; acá también se
 * defiende ese caso por si el contexto no carga. Sin configuración MCP del
 * contenedor, sin permiso o sin empresa activa no se cargan detalles ni se
 * ofrece el flujo. Los detalles visibles salen de
 * `getAuthorizationDetails`, nunca de la URL ni del formulario.
 */

const MENSAJES_ERROR: Partial<Record<CodigoErrorConsentimiento | "deshabilitado", string>> = {
  deshabilitado: "Las conexiones MCP no están habilitadas en este servidor.",
  aprobacion:
    "No se pudo completar la autorización. No revocamos ninguna conexión previa válida: si ya tenías una, sigue activa como estaba. Podés reintentar la aprobación.",
  generica: "No se pudo cargar la solicitud de autorización. Volvé a la aplicación e intentá conectar de nuevo.",
  invalida: "El enlace de autorización no es válido. Volvé a la aplicación e intentá conectar de nuevo.",
  "sesion-web":
    "Tu sesión web no está verificada para esta operación. Volvé a ingresar y verificá el doble factor si lo tenés activo.",
  permisos: "El permiso piloto ya no está en tu perfil en esta empresa.",
  "sin-empresa": "Tu sesión no tiene una empresa activa para autorizar esta conexión.",
};

function primero(valor: string | string[] | undefined): string | null {
  const elegido = Array.isArray(valor) ? valor[0] : valor;
  return typeof elegido === "string" && elegido.length > 0 ? elegido : null;
}

function Marco({ children }: { readonly children: ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center px-6 py-12">
      <section className="w-full max-w-xl space-y-5 rounded-lg border border-border bg-surface p-6 shadow-card">
        {children}
      </section>
    </main>
  );
}

export default async function ConsentimientoOAuthPage({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string | string[]; error?: string | string[] }>;
}) {
  const parametros = await searchParams;
  const authorizationIdCrudo = primero(parametros.authorization_id);
  const authorizationId = esAuthorizationIdValido(authorizationIdCrudo) ? authorizationIdCrudo : null;
  const destino = authorizationId
    ? `/oauth/consent?authorization_id=${authorizationId}`
    : "/oauth/consent";
  const codigoError = primero(parametros.error);
  const mensajeError =
    codigoError && codigoError in MENSAJES_ERROR
      ? MENSAJES_ERROR[codigoError as keyof typeof MENSAJES_ERROR]
      : undefined;

  if (!crearContenedor().conexionesMcp.configuracion()) {
    return (
      <Marco>
        <h1 className="text-2xl font-semibold">Autorización no disponible</h1>
        <Alerta>Las conexiones MCP no están habilitadas en este servidor.</Alerta>
        <p className="text-sm leading-relaxed text-text-2">
          Cerrá esta ventana y volvé a la aplicación que intentó conectarse.
        </p>
      </Marco>
    );
  }

  const actor = await crearContenedor().sesion.actual();
  if (!actor) redirect(`/login?next=${encodeURIComponent(destino)}`);
  if (!actor.sesionVerificada) {
    redirect(`/login/verificar?next=${encodeURIComponent(destino)}`);
  }

  if (actor.esSuperAdmin || actor.empresaId === null) {
    return (
      <Marco>
        <h1 className="text-2xl font-semibold">Elegí una empresa primero</h1>
        <Alerta>
          La conexión queda vinculada a la empresa activa de tu sesión. Elegí una empresa y volvé a
          iniciar la conexión desde la aplicación.
        </Alerta>
        <Link
          href="/empresas"
          className="inline-flex min-h-11 items-center rounded-lg border border-border-control bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2"
        >
          Elegir empresa
        </Link>
      </Marco>
    );
  }

  if (!actor.permisos.has(PERMISO_PILOTO_CONSENTIMIENTO)) {
    return <SinPermiso />;
  }

  if (!authorizationId) {
    return (
      <Marco>
        <h1 className="text-2xl font-semibold">Autorización no disponible</h1>
        <Alerta>{MENSAJES_ERROR.invalida}</Alerta>
        <p className="text-sm leading-relaxed text-text-2">
          Cerrá esta ventana y volvé a la aplicación que intentó conectarse.
        </p>
      </Marco>
    );
  }

  const api = await crearContenedor().conexionesMcp.consentimientoOAuth();
  if (!api) {
    return (
      <Marco>
        <h1 className="text-2xl font-semibold">Autorización no disponible</h1>
        <Alerta>{MENSAJES_ERROR.generica}</Alerta>
      </Marco>
    );
  }

  const resultado = await cargarDetallesConsentimiento({
    actor,
    authorizationId,
    api,
  });

  if (resultado.tipo === "REDIRECCION") {
    redirect(resultado.url);
  }
  if (resultado.tipo === "ERROR") {
    return (
      <Marco>
        <h1 className="text-2xl font-semibold">Autorización no disponible</h1>
        <Alerta>{MENSAJES_ERROR[resultado.codigo] ?? MENSAJES_ERROR.generica}</Alerta>
        <p className="text-sm leading-relaxed text-text-2">
          Cerrá esta ventana y volvé a la aplicación que intentó conectarse.
        </p>
      </Marco>
    );
  }

  const detalles = resultado.detalles;
  const nombreCliente = datosConexionDesdeCliente(detalles.client).nombre;
  const alcances = alcancesVisibles(detalles.scope);

  return (
    <Marco>
      <div className="space-y-2">
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-text-3">
          <Cable size={16} aria-hidden="true" className="text-purple" />
          Conexión MCP · Solo lectura
        </p>
        <h1 className="text-2xl font-semibold">Autorizar {nombreCliente}</h1>
        <p className="text-sm leading-relaxed text-text-2">
          Esta aplicación pide acceso a tu cuenta en RRHH para conectarse por MCP.
        </p>
      </div>

      {mensajeError && <Alerta>{mensajeError}</Alerta>}

      <dl className="space-y-3 rounded-lg border border-border bg-surface-2 p-4 text-sm">
        <div>
          <dt className="font-medium text-text">Cuenta</dt>
          <dd className="text-text-2">{actor.email}</dd>
        </div>
        <div>
          <dt className="font-medium text-text">Empresa</dt>
          <dd className="text-text-2">
            La empresa activa de tu sesión. La conexión queda vinculada a esa empresa exacta.
          </dd>
        </div>
        <div>
          <dt className="font-medium text-text">Permiso de esta conexión</dt>
          <dd className="text-text-2">
            <span className="font-mono">{PERMISO_PILOTO_CONSENTIMIENTO}</span> (solo lectura)
          </dd>
        </div>
        <div>
          <dt className="font-medium text-text">Alcances solicitados</dt>
          <dd className="text-text-2">
            {alcances.length > 0 ? (
              <ul className="list-disc ps-5">
                {alcances.map((alcance) => (
                  <li key={alcance} className="font-mono">
                    {alcance}
                  </li>
                ))}
              </ul>
            ) : (
              "Ninguno adicional"
            )}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-text">Al terminar, volverá a</dt>
          <dd className="break-all font-mono text-[13px] text-text-2">{detalles.redirect_uri}</dd>
        </div>
      </dl>

      <p className="text-sm leading-relaxed text-text-2">
        Al autorizar, la aplicación podrá leer el calendario de feriados de esa empresa con esta
        conexión, usando los permisos que tengas al momento de cada consulta. No podrá escribir
        por MCP ni ver sueldos o legajos por esta conexión. Podés revocar el acceso desde tu perfil
        cuando quieras.
      </p>

      <div className="flex flex-wrap gap-3">
        <form action={aprobarAutorizacion}>
          <input type="hidden" name="authorization_id" value={authorizationId} />
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-dark px-4 text-sm font-medium text-white transition-opacity disabled:opacity-50"
          >
            Autorizar acceso
          </button>
        </form>
        <form action={rechazarAutorizacion}>
          <input type="hidden" name="authorization_id" value={authorizationId} />
          <button
            type="submit"
            className="min-h-11 rounded-lg border border-border-control bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2"
          >
            Rechazar
          </button>
        </form>
      </div>
    </Marco>
  );
}
