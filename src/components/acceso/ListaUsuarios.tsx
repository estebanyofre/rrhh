import type { UsuarioResumen } from "@/application/identidad/ListarUsuarios";
import Link from "next/link";
import { ESTILO_PERFIL, ETIQUETA_PERFIL, iniciales } from "@/components/layout/perfil";

const fecha = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short", timeStyle: "short", timeZone: process.env.APP_TIMEZONE ?? "America/Argentina/Buenos_Aires",
});

export function ListaUsuarios({ usuarios, puedeEditar }: {
  readonly usuarios: readonly UsuarioResumen[];
  readonly puedeEditar: boolean;
}) {
  if (!usuarios.length) return <p className="rounded-lg border bg-surface p-5">Todavía no hay usuarios.</p>;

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
            {puedeEditar && <EditarUsuario usuario={usuario} />}
          </li>
        ))}
      </ul>
      <div tabIndex={0} role="region" aria-label="Tabla de usuarios registrados"
        className="hidden overflow-x-auto rounded-lg border bg-surface focus-visible:foco-visible @min-[48rem]:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Usuarios registrados</caption>
          <thead className="bg-surface-2">
            <tr>
              {["Usuario", "Perfil", "Alcance", "Estado", "Último acceso"].map((titulo) => (
                <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
              ))}
              {puedeEditar && <th scope="col" className="px-4 py-3">Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {usuarios.map((usuario) => (
              <tr key={usuario.id} className="border-t">
                <th scope="row" className="px-4 py-3"><NombreUsuario usuario={usuario} /></th>
                {datosUsuario(usuario).map(([etiqueta, valor]) => (
                  <td key={etiqueta} className="px-4 py-3">{valor}</td>
                ))}
                {puedeEditar && <td className="px-4 py-3"><EditarUsuario usuario={usuario} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EditarUsuario({ usuario }: { readonly usuario: UsuarioResumen }) {
  return (
    <Link href={`/administracion/usuarios?editar=${usuario.id}#editar-perfil`}
      className="inline-flex min-h-11 items-center text-purple underline" aria-label={`Editar usuario: ${usuario.nombre}`}>
      Editar usuario
    </Link>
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
    ["Estado", usuario.activo ? "Activo" : "Inactivo"],
    ["Último acceso", usuario.ultimoAccesoEn ? fecha.format(new Date(usuario.ultimoAccesoEn)) : "Sin acceso registrado"],
  ] as const;
}
