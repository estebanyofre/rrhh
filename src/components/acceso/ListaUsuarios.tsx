import type { UsuarioResumen } from "@/application/identidad/ListarUsuarios";
import { AccionRecuperacion, type EstadoEnlaceRecuperacion } from "./AccionRecuperacion";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { ESTILO_PERFIL, ETIQUETA_PERFIL, iniciales } from "@/components/layout/perfil";

const fecha = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short", timeStyle: "short", timeZone: process.env.APP_TIMEZONE ?? "America/Argentina/Buenos_Aires",
});

type AccionEstado = (estado: { error?: string }, form: FormData) => Promise<{ error?: string }>;
type AccionEnlace = (estado: EstadoEnlaceRecuperacion, form: FormData) => Promise<EstadoEnlaceRecuperacion>;

export function ListaUsuarios({ usuarios, puedeEditar, accionEstado, puedeRestablecer = false, accionRecuperacion, accionRestablecerDobleFactor }: {
  readonly usuarios: readonly UsuarioResumen[];
  readonly puedeEditar: boolean;
  readonly accionEstado?: AccionEstado;
  /** UC-60 (TK-41): ADMIN y RRHH con usuarios:administrar, además de editar. */
  readonly puedeRestablecer?: boolean;
  readonly accionRecuperacion?: AccionEnlace;
  /** UC-71 (TK-56): restablece el doble factor de quien lo tiene activo. */
  readonly accionRestablecerDobleFactor?: AccionEstado;
}) {
  if (!usuarios.length) return <p className="rounded-lg border bg-surface p-5">Todavía no hay usuarios.</p>;

  const mostrarAcciones = puedeEditar
    || (puedeRestablecer && (Boolean(accionRecuperacion) || Boolean(accionRestablecerDobleFactor)));
  const acciones = (usuario: UsuarioResumen) => (
    <AccionesUsuario usuario={usuario} puedeEditar={puedeEditar} accionEstado={accionEstado}
      accionRecuperacion={puedeRestablecer ? accionRecuperacion : undefined}
      accionRestablecerDobleFactor={puedeRestablecer ? accionRestablecerDobleFactor : undefined} />
  );

  return (
    <div className="@container">
      <ul aria-label="Usuarios registrados" className="divide-y rounded-lg border bg-surface @min-[48rem]:hidden">
        {usuarios.map((usuario) => (
          <li key={usuario.id} className="space-y-3 p-4">
            <NombreUsuario usuario={usuario} />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {datosUsuario(usuario).map(([etiqueta, valor]) => (
                <div key={etiqueta} className="contents">
                  <dt className="font-medium">{etiqueta}</dt>
                  <dd className="text-text-2">{valor}</dd>
                </div>
              ))}
            </dl>
            {mostrarAcciones && acciones(usuario)}
          </li>
        ))}
      </ul>
      <div tabIndex={0} role="region" aria-label="Tabla de usuarios registrados"
        className="hidden overflow-x-auto rounded-lg border bg-surface focus-visible:foco-visible @min-[48rem]:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Usuarios registrados</caption>
          <thead className="bg-surface-2">
            <tr>
              {["Usuario", "Perfil", "Alcance", "Estado", "Doble factor", "Último acceso"].map((titulo) => (
                <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
              ))}
              {mostrarAcciones && <th scope="col" className="px-4 py-3">Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {usuarios.map((usuario) => (
              <tr key={usuario.id} className="border-t">
                <th scope="row" className="px-4 py-3"><NombreUsuario usuario={usuario} /></th>
                {datosUsuario(usuario).map(([etiqueta, valor]) => (
                  <td key={etiqueta} className="px-4 py-3">{valor}</td>
                ))}
                {mostrarAcciones && (
                  <td className="px-4 py-3">{acciones(usuario)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AccionesUsuario({ usuario, puedeEditar, accionEstado, accionRecuperacion, accionRestablecerDobleFactor }: {
  readonly usuario: UsuarioResumen;
  readonly puedeEditar: boolean;
  readonly accionEstado?: AccionEstado;
  readonly accionRecuperacion?: AccionEnlace;
  readonly accionRestablecerDobleFactor?: AccionEstado;
}) {
  return (
    <AccionesFila
      editarHref={puedeEditar ? `/administracion/usuarios/${usuario.id}/editar` : undefined}
      etiquetaEditar={`Editar usuario: ${usuario.nombre}`}
    >
      {accionEstado && usuario.estado !== "PENDIENTE" && (
        <BotonConfirmacion
          accion={accionEstado}
          etiqueta={usuario.activo ? "Desactivar" : "Activar"}
          titulo={usuario.activo ? `Desactivar a ${usuario.nombre}` : `Activar a ${usuario.nombre}`}
          descripcion={usuario.activo
            ? "Perderá el acceso aunque tenga una sesión abierta. Su registro y su historial se conservan."
            : "Recuperará el acceso con su perfil y su alcance actuales."}
          etiquetaConfirmar={usuario.activo ? "Sí, desactivar" : "Sí, activar"}
          camposOcultos={{ usuario: usuario.id, activo: String(!usuario.activo) }}
          variant={usuario.activo ? "destructive" : "outline"}
          icono={usuario.activo ? "anular" : "activar"}
        />
      )}
      {accionRecuperacion && (
        <AccionRecuperacion accion={accionRecuperacion} usuarioId={usuario.id} nombre={usuario.nombre} />
      )}
      {accionRestablecerDobleFactor && usuario.dobleFactorActivo && (
        <BotonConfirmacion
          accion={accionRestablecerDobleFactor}
          etiqueta="Restablecer doble factor"
          titulo={`Restablecer el doble factor de ${usuario.nombre}`}
          descripcion="La persona deberá activar de nuevo su app autenticadora para volver a usar el doble factor, y sus dispositivos recordados dejan de servir. Su contraseña no cambia."
          etiquetaConfirmar="Sí, restablecer"
          camposOcultos={{ usuario: usuario.id }}
          variant="destructive"
          icono="anular"
        />
      )}
    </AccionesFila>
  );
}

function NombreUsuario({ usuario }: { readonly usuario: UsuarioResumen }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${ESTILO_PERFIL[usuario.perfil]}`}>
        {iniciales(usuario.nombre)}
      </span>
      <div className="min-w-0">
        <p className="break-words font-semibold">{usuario.nombre}</p>
        <p className="break-all text-sm font-normal text-text-2">{usuario.email}</p>
      </div>
    </div>
  );
}

function datosUsuario(usuario: UsuarioResumen) {
  let alcance = "Toda la empresa";
  if (usuario.perfil === "EMPLEADO") alcance = "Propio legajo";
  if (usuario.perfil === "JEFE_UNIDAD") alcance = usuario.unidades.join(", ") || "Sin unidades";

  return [
    ["Perfil", ETIQUETA_PERFIL[usuario.perfil]],
    ["Alcance", alcance],
    ["Estado", usuario.estado === "PENDIENTE" ? "Invitación pendiente" : usuario.activo ? "Activo" : "Inactivo"],
    ["Doble factor", usuario.dobleFactorActivo ? "Activo" : "Sin activar"],
    ["Último acceso", usuario.ultimoAccesoEn ? fecha.format(new Date(usuario.ultimoAccesoEn)) : "Sin acceso registrado"],
  ] as const;
}
