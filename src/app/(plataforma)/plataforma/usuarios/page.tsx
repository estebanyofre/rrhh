import Link from "next/link";
import { crearContenedor } from "@/lib/container";
import { empresaId as aEmpresaId } from "@/domain/shared/Ids";
import { AccionRecuperacion } from "@/components/acceso/AccionRecuperacion";
import { ETIQUETA_PERFIL, ESTILO_PERFIL, iniciales } from "@/components/layout/perfil";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { Alerta } from "@/components/ui/alerta";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { BarraFiltros, FiltroSelect, FiltroTexto } from "@/components/ui/filtros";
import { cancelarInvitacion, cambiarEstadoMembresia, generarEnlaceRecuperacion, restablecerDobleFactor } from "./acciones";

export const metadata = { title: "Usuarios de plataforma" };
export const dynamic = "force-dynamic";

const fecha = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: process.env.APP_TIMEZONE ?? "America/Argentina/Buenos_Aires",
});

const ERRORES: Record<string, string> = {
  "AUT-SIN-PERMISO": "No tenés permiso para modificar usuarios de plataforma.",
  "AUT-FUERA-DE-ALCANCE": "Esa membresía ya no está disponible.",
  "USR-NO-MIEMBRO": "Ese usuario ya no es miembro de esa empresa.",
  "USR-SIN-INVITACION": "Ya no hay una invitación pendiente para cancelar.",
};

const ESTADO_MEMBRESIA: Record<string, string> = {
  PENDIENTE: "Invitación pendiente",
  RECHAZADA: "Invitación rechazada",
};

/**
 * UC-61 (TK-43, ADR 0016): solo super admin. Una fila por usuario y empresa,
 * con filtro por empresa además de texto, perfil y estado. Sin datos de
 * negocio: identidad y acceso solamente.
 */
export default async function UsuariosPlataformaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parametros = await searchParams;
  const textoDe = (clave: string): string => {
    const valor = parametros[clave];
    return typeof valor === "string" ? valor : "";
  };
  const contenedor = crearContenedor();
  const usuario = await contenedor.sesion.actual();
  if (!usuario?.esSuperAdmin) return null;

  const busqueda = textoDe("buscar").trim();
  const empresaParam = textoDe("empresa");
  const empresaFiltro =
    /^[1-9]\d*$/.test(empresaParam) && Number.isSafeInteger(Number(empresaParam))
      ? aEmpresaId(Number(empresaParam))
      : null;
  const perfil = textoDe("perfil") in ETIQUETA_PERFIL ? textoDe("perfil") : "";
  const estado = ["activos", "inactivos", "pendientes"].includes(textoDe("estado")) ? textoDe("estado") : "";

  const [resumen, todos] = await Promise.all([
    contenedor.plataforma.listar(usuario),
    contenedor.plataforma.listarUsuarios(usuario, empresaFiltro),
  ]);
  const texto = busqueda.toLocaleLowerCase("es-AR");
  const filtrados = todos.filter((fila) => {
    const coincideTexto = !texto || `${fila.nombre} ${fila.email}`.toLocaleLowerCase("es-AR").includes(texto);
    const coincidePerfil = !perfil || fila.perfil === perfil;
    const coincideEstado =
      !estado ||
      (estado === "pendientes"
        ? fila.estado === "PENDIENTE"
        : fila.estado === "ACTIVA" && (estado === "activos" ? fila.activo : !fila.activo));
    return coincideTexto && coincidePerfil && coincideEstado;
  });
  const filtrado = Boolean(busqueda || empresaFiltro || perfil || estado);
  const codigoError = textoDe("error");
  const alcance = (fila: (typeof filtrados)[number]): string => {
    if (fila.perfil === "EMPLEADO") return "Propio legajo";
    if (fila.perfil === "JEFE_UNIDAD") return fila.unidades.join(", ") || "Sin unidades";
    return "Toda la empresa";
  };

  return (
    <section aria-labelledby="titulo-usuarios-plataforma" className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-text-3">Plataforma</p>
        <h1 id="titulo-usuarios-plataforma" className="mt-1 text-3xl font-semibold">Usuarios de todas las empresas</h1>
        <p className="mt-2 text-sm text-text-2">
          Una fila por usuario y empresa. Acá solo se administra identidad y acceso: los datos de cada empresa los ve su gente.
        </p>
      </div>

      {codigoError && <Alerta>{ERRORES[codigoError] ?? "No se pudo completar la operación."}</Alerta>}
      {textoDe("membresia-actualizada") === "1" && (
        <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Membresía actualizada.</p>
      )}
      {textoDe("invitacion-cancelada") === "1" && (
        <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Invitación cancelada.</p>
      )}

      <BarraFiltros accion="/plataforma/usuarios" filtrado={filtrado} limpiarHref="/plataforma/usuarios">
        <FiltroSelect id="filtrar-empresa-plataforma" name="empresa" etiqueta="Empresa"
          valor={empresaFiltro ? String(empresaFiltro) : ""} todos="Todas las empresas"
          opciones={resumen.empresas.map((empresa) => ({ valor: String(empresa.id), etiqueta: empresa.nombre }))} />
        <FiltroTexto id="buscar-usuario-plataforma" etiqueta="Buscar por nombre o correo" valor={busqueda}
          marcador="Ana Paz, ana@…" />
        <FiltroSelect id="filtrar-perfil-plataforma" name="perfil" etiqueta="Perfil" valor={perfil}
          opciones={Object.entries(ETIQUETA_PERFIL).map(([valor, etiqueta]) => ({ valor, etiqueta }))} />
        <FiltroSelect id="filtrar-estado-plataforma" name="estado" etiqueta="Estado" valor={estado} opciones={[
          { valor: "activos", etiqueta: "Activos" },
          { valor: "inactivos", etiqueta: "Inactivos" },
          { valor: "pendientes", etiqueta: "Invitación pendiente" },
        ]} />
      </BarraFiltros>

      {filtrados.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          {filtrado ? (
            <>
              No hay usuarios que coincidan con la búsqueda y los filtros.{" "}
              <Link href="/plataforma/usuarios" className="text-purple underline">Limpiar filtros</Link>
            </>
          ) : (
            "Todavía no hay usuarios con membresías en ninguna empresa."
          )}
        </p>
      ) : (
        <div tabIndex={0} role="region" aria-label="Tabla de usuarios de todas las empresas"
          className="overflow-x-auto rounded-lg border border-border bg-surface focus-visible:foco-visible">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Usuarios de todas las empresas, una fila por membresía</caption>
            <thead className="bg-surface-2">
              <tr>
                {["Empresa", "Usuario", "Perfil", "Unidades", "Estado", "Doble factor", "Último acceso", "Acciones"].map((titulo) => (
                  <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtrados.map((fila) => (
                <tr key={`${fila.empresaId}-${fila.id}`} className="border-t align-top">
                  <td className="px-4 py-3 font-medium">{fila.empresaNombre}</td>
                  <th scope="row" className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${ESTILO_PERFIL[fila.perfil]}`}>
                        {iniciales(fila.nombre)}
                      </span>
                      <div className="min-w-0">
                        <p className="break-words font-semibold">{fila.nombre}</p>
                        <p className="break-all text-sm font-normal text-text-2">{fila.email}</p>
                      </div>
                    </div>
                  </th>
                  <td className="px-4 py-3">{ETIQUETA_PERFIL[fila.perfil]}</td>
                  <td className="px-4 py-3">{alcance(fila)}</td>
                  <td className="px-4 py-3">
                    {ESTADO_MEMBRESIA[fila.estado] ?? (fila.activo ? "Activo" : "Inactivo")}
                  </td>
                  <td className="px-4 py-3">{fila.dobleFactorActivo ? "Activo" : "Sin activar"}</td>
                  <td className="px-4 py-3">
                    {fila.ultimoAcceso ? fecha.format(new Date(fila.ultimoAcceso)) : "Sin acceso registrado"}
                  </td>
                  <td className="px-4 py-3">
                    <AccionesFila
                      editarHref={`/plataforma/usuarios/${fila.empresaId}/${fila.id}/editar`}
                      etiquetaEditar={`Editar usuario: ${fila.nombre} en ${fila.empresaNombre}`}
                    >
                      {fila.estado === "PENDIENTE" ? (
                        <form action={cancelarInvitacion}>
                          <input type="hidden" name="empresaId" value={fila.empresaId} />
                          <input type="hidden" name="usuario" value={fila.id} />
                          <button type="submit" className="min-h-9 rounded-lg border border-border-control px-3 text-xs font-medium hover:bg-surface-2">
                            Cancelar invitación
                          </button>
                        </form>
                      ) : (
                        <BotonConfirmacion
                          accion={cambiarEstadoMembresia}
                          etiqueta={fila.activo ? "Desactivar" : "Activar"}
                          titulo={fila.activo ? `Desactivar a ${fila.nombre} en ${fila.empresaNombre}` : `Activar a ${fila.nombre} en ${fila.empresaNombre}`}
                          descripcion={fila.activo
                            ? "Perderá el acceso a esta empresa aunque tenga una sesión abierta. Sus membresías en otras empresas no cambian."
                            : "Recuperará el acceso a esta empresa con su perfil y su alcance actuales."}
                          etiquetaConfirmar={fila.activo ? "Sí, desactivar" : "Sí, activar"}
                          camposOcultos={{ empresaId: String(fila.empresaId), usuario: fila.id, activo: String(!fila.activo) }}
                          variant={fila.activo ? "destructive" : "outline"}
                          icono={fila.activo ? "anular" : "activar"}
                        />
                      )}
                      <AccionRecuperacion accion={generarEnlaceRecuperacion} usuarioId={fila.id} nombre={fila.nombre} />
                      {fila.dobleFactorActivo && (
                        <BotonConfirmacion
                          accion={restablecerDobleFactor}
                          etiqueta="Restablecer doble factor"
                          titulo={`Restablecer el doble factor de ${fila.nombre}`}
                          descripcion="La persona deberá activar de nuevo su app autenticadora para volver a usar el doble factor, y sus dispositivos recordados dejan de servir. Su contraseña no cambia."
                          etiquetaConfirmar="Sí, restablecer"
                          camposOcultos={{ usuario: fila.id }}
                          variant="destructive"
                          icono="anular"
                        />
                      )}
                    </AccionesFila>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
