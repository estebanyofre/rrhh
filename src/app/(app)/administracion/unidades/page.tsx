import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { SesionRequerida } from "@/components/acceso/SesionRequerida";
import { ListaUnidades } from "@/components/organizacion/ListaUnidades";
import { FormularioAltaUnidad } from "@/components/organizacion/FormularioAltaUnidad";
import { guardarDesactivacionUnidad, guardarNombreUnidad, guardarUnidad } from "./acciones";
import { FormularioNombreUnidad } from "@/components/organizacion/FormularioNombreUnidad";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";

export const metadata: Metadata = {
  title: "Unidades de negocio",
};

// Toda la aplicación es privada: el contenido depende del usuario que pregunta.
// Sin esto, el build podría prerenderizar el estado "sin sesión" y servirlo a todos.
export const dynamic = "force-dynamic";

/**
 * Bala trazadora: sesión verificada, permiso en el caso de uso, lectura con
 * RLS y pantalla. La cantidad de empleados activos llega con Personal (T1.3).
 */
export default async function UnidadesPage({ searchParams }: Partial<PageProps<"/administracion/unidades">> = {}) {
  const { sesion, organizacion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario) return <SesionRequerida />;

  const unidades = await organizacion.listarUnidades(usuario).catch((error: unknown) => {
    if (error instanceof DomainError && error.codigo === "AUT-SIN-PERMISO") return null;
    throw error;
  });
  if (unidades === null) return <SinPermiso />;
  const parametros = await searchParams;
  const alcance = usuario.alcance;
  const editables = unidades.filter(({ id }) => alcance.tipo === "TODAS" || alcance.unidades.some((unidad) => unidad === id));
  const seleccionada = editables.find(({ id }) => String(id) === parametros?.editar);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {parametros?.editada === "1" && <p role="status">Nombre de la unidad actualizado.</p>}
      {parametros?.desactivada === "1" && <p role="status">Unidad de negocio desactivada.</p>}
      <ListaUnidades unidades={unidades} editables={new Set(editables.map(({ id }) => id))} />
      {seleccionada && <FormularioNombreUnidad key={seleccionada.id} unidad={seleccionada}
        accion={guardarNombreUnidad} desactivar={guardarDesactivacionUnidad} />}
      <FormularioAltaUnidad accion={guardarUnidad} />
    </div>
  );
}
