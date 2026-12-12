import { Building2, Plus } from "lucide-react";
import { crearContenedor } from "@/lib/container";
import { Alerta } from "@/components/ui/alerta";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { cancelarInvitacionPendiente, cambiarActivaEmpresa, invitarOtroPrimerAdmin } from "./acciones";

export const metadata = { title: "Plataforma" };
export const dynamic = "force-dynamic";

const fecha = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: process.env.APP_TIMEZONE ?? "America/Argentina/Buenos_Aires",
});

const ERRORES: Record<string, string> = {
  "PLT-EMPRESA-NO-ENCONTRADA": "Esa empresa no existe o ya no está disponible.",
  "PLT-NOMBRE-VACIO": "La empresa necesita un nombre.",
  "PLT-DATOS-INVALIDOS": "Revisá los datos cargados e intentá de nuevo.",
  "USR-YA-ES-MIEMBRO": "Ese usuario ya es administrador de la empresa.",
  "USR-SUPERADMIN-NO-INVITABLE": "La cuenta de super admin no puede ser miembro de una empresa.",
  "USR-SIN-INVITACION": "Ya no hay una invitación pendiente para cancelar.",
};

const ESTADO_PRIMER_ADMIN: Record<string, string> = {
  ACTIVA: "Administrador listo",
  PENDIENTE: "Invitación pendiente",
  "SIN-ADMIN": "Sin administrador",
};

/** UC-57 (TK-39): solo agregados por empresa, sin datos de negocio ni personas. */
export default async function PlataformaPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const parametros = await searchParams;
  const codigoError = Array.isArray(parametros.error) ? parametros.error[0] : parametros.error;
  const contenedor = crearContenedor();
  const usuario = await contenedor.sesion.actual();
  if (!usuario?.esSuperAdmin) return null;

  const vista = await contenedor.plataforma.listar(usuario);
  const tarjetas = [
    { etiqueta: "Empresas", valor: vista.totales.empresas, clase: "bg-lavender" },
    { etiqueta: "Empresas activas", valor: vista.totales.activas, clase: "bg-mint" },
    { etiqueta: "Membresías activas", valor: vista.totales.membresiasActivas, clase: "bg-sky-blue" },
    { etiqueta: "Legajos cargados", valor: vista.totales.empleados, clase: "bg-soft-pink" },
  ];

  return (
    <section aria-labelledby="titulo-plataforma" className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-text-3">Plataforma</p>
          <h1 id="titulo-plataforma" className="mt-1 text-3xl font-semibold">Resumen de empresas</h1>
          <p className="mt-2 text-sm text-text-2">
            Conteos y actividad por empresa. Los datos de cada empresa solo los ve su gente.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/plataforma/usuarios"
            className="flex min-h-11 items-center rounded-lg border border-border-control px-4 text-sm font-medium hover:bg-surface-2"
          >
            Usuarios de todas las empresas
          </a>
          <a
            href="/plataforma/empresas/nueva"
            className="flex min-h-11 items-center gap-2 rounded-lg bg-dark px-4 text-sm font-medium text-white"
          >
            <Plus size={16} aria-hidden="true" />
            Nueva empresa
          </a>
        </div>
      </div>

      {codigoError && <Alerta>{ERRORES[codigoError] ?? "No se pudo completar la operación."}</Alerta>}

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Totales de la plataforma">
        {tarjetas.map((tarjeta) => (
          <li key={tarjeta.etiqueta} className={`rounded-[18px] ${tarjeta.clase} p-5`}>
            <p className="text-sm font-medium">{tarjeta.etiqueta}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{tarjeta.valor}</p>
          </li>
        ))}
      </ul>

      <section aria-labelledby="titulo-empresas" className="space-y-3">
        <h2 id="titulo-empresas" className="flex items-center gap-2 text-lg font-semibold">
          <Building2 size={18} aria-hidden="true" className="text-purple" />
          Empresas
        </h2>
        {vista.empresas.length === 0 ? (
          <p className="rounded-[18px] border border-border bg-surface p-5 text-sm text-text-2">
            Todavía no hay empresas creadas. La primera se crea con «Nueva empresa».
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[18px] border border-border bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">Empresas del sistema con sus agregados</caption>
              <thead className="bg-surface-2">
                <tr>
                  {["Empresa", "Estado", "Usuarios activos", "Legajos", "Último acceso", "Primer administrador", "Acciones"].map((titulo) => (
                    <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vista.empresas.map((empresa) => (
                  <tr key={empresa.id} className="border-t align-top">
                    <th scope="row" className="px-4 py-3 font-semibold">{empresa.nombre}</th>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${empresa.activa ? "bg-mint" : "bg-coral"}`}>
                        {empresa.activa ? "Activa" : "Suspendida"}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{empresa.usuariosActivos}</td>
                    <td className="px-4 py-3 tabular-nums">{empresa.empleados}</td>
                    <td className="px-4 py-3">
                      {empresa.ultimoAcceso ? fecha.format(new Date(empresa.ultimoAcceso)) : "Sin acceso registrado"}
                    </td>
                    <td className="px-4 py-3">
                      <p>{ESTADO_PRIMER_ADMIN[empresa.primerAdmin] ?? empresa.primerAdmin}</p>
                      {empresa.primerAdminEmail && (
                        <p className="text-xs text-text-3">{empresa.primerAdminEmail}</p>
                      )}
                      {empresa.primerAdmin === "PENDIENTE" && empresa.primerAdminUsuario && (
                        <form action={cancelarInvitacionPendiente} className="mt-2">
                          <input type="hidden" name="empresaId" value={empresa.id} />
                          <input type="hidden" name="objetivo" value={empresa.primerAdminUsuario} />
                          <button type="submit" className="min-h-9 rounded-lg border border-border-control px-3 text-xs font-medium hover:bg-surface-2">
                            Cancelar invitación
                          </button>
                        </form>
                      )}
                      {empresa.primerAdmin !== "ACTIVA" && (
                        <form action={invitarOtroPrimerAdmin} className="mt-2 space-y-2">
                          <input type="hidden" name="empresaId" value={empresa.id} />
                          <input required type="email" name="email" placeholder="Correo del administrador" aria-label={`Correo del administrador de ${empresa.nombre}`} className="min-h-9 w-full rounded-lg border border-border-control px-2 text-sm" />
                          <input required type="text" name="nombres" placeholder="Nombres" aria-label="Nombres" className="min-h-9 w-full rounded-lg border border-border-control px-2 text-sm" />
                          <input required type="text" name="apellido" placeholder="Apellido" aria-label="Apellido" className="min-h-9 w-full rounded-lg border border-border-control px-2 text-sm" />
                          <button type="submit" className="min-h-9 rounded-lg bg-dark px-3 text-xs font-medium text-white">
                            Invitar administrador
                          </button>
                        </form>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <BotonConfirmacion
                        accion={cambiarActivaEmpresa}
                        etiqueta={empresa.activa ? "Suspender" : "Reactivar"}
                        titulo={empresa.activa ? `Suspender a ${empresa.nombre}` : `Reactivar a ${empresa.nombre}`}
                        descripcion={empresa.activa
                          ? "Sus usuarios no podrán entrar hasta reactivarla. No se borra ningún dato."
                          : "Sus usuarios volverán a tener acceso con su perfil y alcance de siempre."}
                        etiquetaConfirmar={empresa.activa ? "Sí, suspender" : "Sí, reactivar"}
                        camposOcultos={{ empresaId: String(empresa.id), activa: String(!empresa.activa) }}
                        variant={empresa.activa ? "destructive" : "outline"}
                        icono={empresa.activa ? "anular" : "activar"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
