import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { SesionRequerida } from "@/components/acceso/SesionRequerida";
import { ListaUnidades } from "@/components/organizacion/ListaUnidades";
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
export default async function UnidadesPage() {
  const { sesion, organizacion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario) return <SesionRequerida />;

  const unidades = await organizacion.listarUnidades(usuario).catch((error: unknown) => {
    if (error instanceof DomainError && error.codigo === "AUT-SIN-PERMISO") return null;
    throw error;
  });
  if (unidades === null) return <SinPermiso />;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <ListaUnidades unidades={unidades} />
    </main>
  );
}
