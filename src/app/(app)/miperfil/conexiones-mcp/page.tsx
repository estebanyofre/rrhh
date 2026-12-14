import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cable } from "lucide-react";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { AccionRotarConexion, FormularioCrearConexion } from "@/components/seguridad/ConexionesMcp";
import { PERMISOS_OPERATIVOS_MCP } from "@/components/seguridad/permisosOperativosMcp";
import { Alerta } from "@/components/ui/alerta";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";
import { crearConexion, revocarConexion } from "./acciones";
import { confirmarSolicitud, rechazarSolicitud } from "./confirmaciones-acciones";

export const metadata: Metadata = { title: "Conexiones MCP" };

const ETIQUETAS_CONFIRMACION: Readonly<Record<string, string>> = {
  registrar_baja: "Baja de empleado",
  registrar_sancion: "Registro de sanción",
  anular_sancion: "Anulación de sanción",
};
const ETIQUETAS_RESUMEN: Readonly<Record<string, string>> = {
  sancionId: "Sanción", empleadoId: "Empleado", nombreCompleto: "Nombre",
  fechaEgreso: "Fecha de egreso", motivo: "Motivo", nivelId: "Nivel",
  nivelCodigo: "Código del nivel", nivelNombre: "Nivel", fechaHecho: "Fecha del hecho",
  fechaAplicacion: "Fecha de aplicación", titulo: "Título", descripcion: "Descripción",
  vencimiento: "Vencimiento", estado: "Estado",
};

const fechaYHora = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: process.env.APP_TIMEZONE ?? "America/Argentina/Buenos_Aires",
});
const soloFecha = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: process.env.APP_TIMEZONE ?? "America/Argentina/Buenos_Aires",
});

function formatear(valor: Date | string | null): string {
  if (!valor) return "Sin registro";
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? "Sin registro" : fechaYHora.format(fecha);
}

function formatearVencimiento(valor: Date | string | null): string {
  if (!valor) return "Sin vencimiento";
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? "Sin vencimiento" : soloFecha.format(fecha);
}

/**
 * TK-85 · conexiones MCP propias, dentro de Mi perfil. Detrás de la misma
 * configuración explícita del transporte, publicada por el contenedor: sin
 * URL pública válida no hay endpoint ni gestión. Emitir una clave
 * requiere `feriados:administrar`; el titular conserva la revocación.
 */
export default async function ConexionesMcpPage() {
  const { sesion, conexionesMcp } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor) redirect("/login");
  if (actor.esSuperAdmin || actor.empresaId === null || actor.perfil === null) return <SinPermiso />;
  if (!actor.sesionVerificada) redirect("/login/verificar");
  const permisosDisponibles = PERMISOS_OPERATIVOS_MCP.filter((permiso) => actor.permisos.has(permiso));
  const puedeEmitir = permisosDisponibles.length > 0;

  const configuracion = conexionesMcp.configuracion();
  let conexiones: Awaited<ReturnType<typeof conexionesMcp.listarPropias>> = [];
  let conexionesEmpresa: Awaited<ReturnType<typeof conexionesMcp.listarEmpresa>> = [];
  if (configuracion) {
    try {
      conexiones = await conexionesMcp.listarPropias(actor);
      if (actor.perfil === "ADMIN") conexionesEmpresa = await conexionesMcp.listarEmpresa(actor);
    } catch (error) {
      if (error instanceof DomainError && error.codigo === "AUT-SESION-PENDIENTE") {
        redirect("/login/verificar");
      }
      throw error;
    }
  }

  let confirmaciones: Awaited<ReturnType<typeof conexionesMcp.listarConfirmaciones>> = [];
  if (actor.perfil === "RRHH" || actor.perfil === "ADMIN") {
    try {
      confirmaciones = await conexionesMcp.listarConfirmaciones(actor);
    } catch (error) {
      if (error instanceof DomainError && error.codigo === "AUT-SESION-PENDIENTE") {
        redirect("/login/verificar");
      }
      throw error;
    }
  }

  return (
    <section className="mx-auto w-full max-w-4xl space-y-6">
      <Link href="/miperfil/seguridad" className="text-sm text-purple underline">
        Volver a Seguridad
      </Link>
      <EncabezadoListado
        titulo="Conexiones MCP"
        descripcion="Tus herramientas externas conectadas para consultar el calendario de feriados, solo en lectura."
      />

      {!configuracion ? (
        <Alerta>Las conexiones MCP no están habilitadas en este servidor.</Alerta>
      ) : (
        <>
          <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Cable size={20} aria-hidden="true" className="text-purple" />
              Dirección del servidor MCP
            </h2>
            <p className="text-sm leading-relaxed text-text-2">
              Pegá esta dirección en tu herramienta, junto con el secreto de la conexión.
              El secreto es tuyo: vale solo con los permisos de esta conexión.
            </p>
            <p className="break-all rounded-lg border border-border bg-surface-2 px-3 py-2 font-mono text-sm">
              {configuracion.urlPublica}
            </p>
          </div>

          {puedeEmitir && (
            <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
              <FormularioCrearConexion accion={crearConexion} permisosDisponibles={permisosDisponibles} />
            </div>
          )}

          <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold">Mis conexiones</h2>
        {conexiones.length === 0 ? (
          <p className="text-sm text-text-2">Todavía no tenés conexiones MCP creadas.</p>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="conexiones-mcp-tabla"
            className="overflow-auto rounded-lg border border-border"
          >
            <table className="w-full text-left text-sm">
              <caption id="conexiones-mcp-tabla" className="sr-only">Tus conexiones MCP</caption>
              <thead>
                <tr className="border-b border-border bg-surface-2">
                  <th scope="col" className="p-3">Conexión</th>
                  <th scope="col" className="p-3">Permisos</th>
                  <th scope="col" className="p-3">Vencimiento</th>
                  <th scope="col" className="p-3">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {conexiones.map((conexion) => (
                  <tr key={conexion.id} className="align-top">
                    <th scope="row" className="p-3">
                      <span className="block font-medium">{conexion.nombre}</span>
                      <span className="block text-text-2">
                        {conexion.integracion} · {conexion.tipo === "CLAVE" ? "Clave" : "OAuth"}
                      </span>
                      <span className="block text-text-2">
                        {conexion.permite_escritura ? "Con escritura" : "Solo lectura"}
                      </span>
                      <span className="block text-text-2">
                        Creada el {formatear(conexion.creado_en)} · Último uso: {formatear(conexion.ultimo_uso_en)}
                      </span>
                    </th>
                    <td className="p-3">
                      {conexion.permisos.length > 0 ? conexion.permisos.join(", ") : "Sin permisos"}
                    </td>
                    <td className="p-3 whitespace-nowrap">{formatearVencimiento(conexion.expira_en)}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        {conexion.tipo === "CLAVE" && (
                          <AccionRotarConexion conexionId={conexion.id} nombre={conexion.nombre} />
                        )}
                        <BotonConfirmacion
                          accion={revocarConexion}
                          etiqueta="Revocar"
                          titulo={`Revocar ${conexion.nombre}`}
                          descripcion="La conexión deja de funcionar de inmediato con su secreto actual. Podés crear una nueva cuando quieras. Esta acción no se puede deshacer."
                          etiquetaConfirmar="Sí, revocar"
                          camposOcultos={{ conexionId: conexion.id }}
                          variant="outline"
                          icono="anular"
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
          </div>

          {actor.perfil === "ADMIN" && (
            <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
              <h2 className="text-lg font-semibold">Conexiones de la empresa</h2>
              <p className="text-sm text-text-2">
                Como ADMIN de esta empresa podés revocar conexiones ajenas activas. No podés rotarlas ni autorizarlas en nombre de su titular.
              </p>
              {conexionesEmpresa.length === 0 ? (
                <p className="text-sm text-text-2">No hay conexiones activas en la empresa.</p>
              ) : (
                <ul className="space-y-3">
                  {conexionesEmpresa.map((conexion) => (
                    <li key={conexion.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3 last:border-b-0 last:pb-0">
                      <div>
                        <span className="block font-medium">{conexion.nombre}</span>
                        <span className="block text-text-2">
                          {conexion.titular} · {conexion.integracion} · {conexion.tipo === "CLAVE" ? "Clave" : "OAuth"} · {conexion.permite_escritura ? "Con escritura" : "Solo lectura"}
                        </span>
                        <span className="block text-sm text-text-2">
                          {conexion.permisos.length > 0 ? conexion.permisos.join(", ") : "Sin permisos"} · Vence: {formatearVencimiento(conexion.expira_en)}
                        </span>
                        <span className="block text-sm text-text-2">
                          Creada el {formatear(conexion.creado_en)} · Último uso: {formatear(conexion.ultimo_uso_en)}
                        </span>
                      </div>
                      <BotonConfirmacion
                        accion={revocarConexion}
                        etiqueta="Revocar"
                        titulo={`Revocar ${conexion.nombre}`}
                        descripcion="La conexión deja de funcionar de inmediato. Esta acción no se puede deshacer."
                        etiquetaConfirmar="Sí, revocar"
                        camposOcultos={{ conexionId: conexion.id }}
                        variant="outline"
                        icono="anular"
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      {(actor.perfil === "RRHH" || actor.perfil === "ADMIN") && (
        <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
          <h2 className="text-lg font-semibold">Confirmaciones solicitadas por MCP</h2>
          <p className="text-sm text-text-2">
            Revisá los datos antes de aprobar. La herramienta MCP solo podrá ejecutar lo confirmado y no vencido.
          </p>
          {confirmaciones.length === 0 ? (
            <p className="text-sm text-text-2">No hay confirmaciones pendientes ni confirmadas sin ejecutar.</p>
          ) : (
            <ul className="space-y-4">
              {confirmaciones.map((confirmacion) => (
                <li key={confirmacion.id} className="space-y-2 border-b border-border pb-4 last:border-b-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="block font-medium">
                        {ETIQUETAS_CONFIRMACION[confirmacion.operacion] ?? confirmacion.operacion}
                      </span>
                      <span className="block text-sm text-text-2">
                        Solicitada por {confirmacion.solicitante} · Creada el {formatear(confirmacion.creadaEn)} · Vence el {formatear(confirmacion.expiraEn)}
                      </span>
                      <span className="block text-sm text-text-2">
                        Estado: {confirmacion.estado === "CONFIRMADA" ? "Confirmada, esperando ejecución" : "Pendiente de revisión"}
                      </span>
                    </div>
                    {confirmacion.estado === "PENDIENTE" && (
                      <div className="flex flex-wrap gap-2">
                        <BotonConfirmacion
                          accion={confirmarSolicitud}
                          etiqueta="Aprobar"
                          titulo="Aprobar solicitud MCP"
                          descripcion="La herramienta podrá ejecutar exactamente estos datos hasta que venzan. Revisalos antes de confirmar."
                          etiquetaConfirmar="Sí, aprobar"
                          camposOcultos={{ confirmacionId: String(confirmacion.id) }}
                          variant="outline"
                          icono="activar"
                        />
                        <BotonConfirmacion
                          accion={rechazarSolicitud}
                          etiqueta="Rechazar"
                          titulo="Rechazar solicitud MCP"
                          descripcion="La herramienta no podrá ejecutar esta solicitud."
                          etiquetaConfirmar="Sí, rechazar"
                          camposOcultos={{ confirmacionId: String(confirmacion.id) }}
                          variant="destructive"
                          icono="anular"
                        />
                      </div>
                    )}
                  </div>
                  <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[12rem_1fr]">
                    {Object.entries(confirmacion.resumen).map(([clave, valor]) => (
                      <div key={clave} className="contents">
                        <dt className="font-medium">{ETIQUETAS_RESUMEN[clave] ?? clave}</dt>
                        <dd className="break-words">{valor === null || valor === undefined || valor === "" ? "—" : String(valor)}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
