import type { Metadata } from "next";
import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { SesionRequerida } from "@/components/acceso/SesionRequerida";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";
import { desactivarEstablecimientoDesdeListado } from "./acciones";

export const metadata: Metadata = { title: "Establecimientos" };

export const dynamic = "force-dynamic";

/** TK-70 · UC-83: establecimientos de la empresa activa (RN-LAB-04/05). */
export default async function EstablecimientosPage({ searchParams }: PageProps<"/administracion/establecimientos">) {
  const { sesion, personal } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario) return <SesionRequerida />;
  const establecimientos = await personal.listarEstablecimientos(usuario).catch((error: unknown) => {
    if (error instanceof DomainError && error.codigo === "AUT-SIN-PERMISO") return null;
    throw error;
  });
  if (establecimientos === null) return <SinPermiso />;
  const parametros = await searchParams;
  const puedeEscribir = usuario.permisos.has("personal:escribir");

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Establecimientos"
        descripcion={`${establecimientos.length} ${establecimientos.length === 1 ? "establecimiento" : "establecimientos"}`}
        accion={puedeEscribir
          ? <BotonNuevo href="/administracion/establecimientos/nueva">Nuevo establecimiento</BotonNuevo>
          : undefined}
      />

      {parametros.creado === "1" && <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Establecimiento creado.</p>}

      {establecimientos.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          Todavía no hay establecimientos cargados.{" "}
          {puedeEscribir && (
            <Link href="/administracion/establecimientos/nueva" className="text-purple underline">Crear el primero</Link>
          )}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-surface">
          <table className="w-full text-left text-sm" aria-label="Establecimientos">
            <thead>
              <tr className="border-b text-text-2">
                <th className="px-4 py-3 font-medium">Código</th>
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Jurisdicción</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                {puedeEscribir && <th className="px-4 py-3 font-medium"><span className="sr-only">Acciones</span></th>}
              </tr>
            </thead>
            <tbody>
              {establecimientos.map((establecimiento) => (
                <tr key={establecimiento.id} className="border-b last:border-0">
                  <td className="px-4 py-3 font-medium">{establecimiento.codigo}</td>
                  <td className="px-4 py-3">{establecimiento.nombre}</td>
                  <td className="px-4 py-3">{establecimiento.jurisdiccion ?? "—"}</td>
                  <td className="px-4 py-3">{establecimiento.activa ? "Activo" : "Inactivo"}</td>
                  {puedeEscribir && (
                    <td className="px-4 py-3">
                      {establecimiento.activa && (
                        <BotonConfirmacion
                          accion={desactivarEstablecimientoDesdeListado}
                          etiqueta="Desactivar"
                          titulo="Desactivar establecimiento"
                          descripcion="Queda inactivo para nuevas asignaciones. Las asignaciones históricas se conservan; con una vigente, la desactivación no procede."
                          etiquetaConfirmar="Sí, desactivar"
                          camposOcultos={{ establecimiento: String(establecimiento.id) }}
                          variant="outline"
                        />
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
