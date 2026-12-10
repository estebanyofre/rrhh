import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioEmpleado } from "@/components/personal/FormularioEmpleado";
import type { OpcionesAltaEmpleado } from "@/application/personal/ConsultarOpcionesAlta";
import { crearContenedor } from "@/lib/container";
import { guardarEmpleado } from "./acciones";

export const metadata = { title: "Nuevo empleado" };

/** Qué falta para habilitar el alta (UC-06): cada opción con dónde se resuelve. */
function avisos(opciones: OpcionesAltaEmpleado): readonly string[] {
  const avisos: string[] = [];
  if (opciones.unidades.length === 0) {
    avisos.push("una unidad de negocio activa (Administración → Unidades de negocio)");
  }
  if (opciones.categorias.length === 0) {
    avisos.push("una categoría activa (Personal → Categorías)");
  }
  if (opciones.formasPago.length === 0) {
    avisos.push("una forma de pago activa");
  }
  return avisos;
}

export default async function NuevoEmpleadoPage() {
  const { sesion, personal } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("personal:escribir")) return <SinPermiso />;
  const opciones = await personal.opcionesAltaEmpleado(usuario);
  const puedeCrear = opciones && opciones.unidades.length > 0 && opciones.categorias.length > 0
    && opciones.formasPago.length > 0;
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <h1 id="titulo-alta-empleado" className="text-[28px] font-semibold">Nuevo empleado</h1>
      <p className="text-sm text-text-2">La unidad de negocio y la categoría quedan asignadas desde la fecha de ingreso.</p>
      {puedeCrear ? <FormularioEmpleado accion={guardarEmpleado} opciones={opciones} /> : (
        <div className="space-y-3 rounded-lg border bg-surface p-5">
          {opciones ? (
            <>
              <p className="text-sm">Para crear un legajo falta configurar:</p>
              <ul className="list-inside list-disc space-y-1 text-sm text-text-2">
                {avisos(opciones).map((aviso) => <li key={aviso}>{aviso}</li>)}
              </ul>
              <p className="text-sm text-text-2">
                Cuando lo resuelvas, volvé a esta pantalla.{" "}
                <Link href="/personal/categorias" className="text-purple underline">Ir a categorías</Link>
              </p>
            </>
          ) : (
            <p className="text-sm">
              Todavía no hay una empresa configurada. Un Admin puede crearla en{" "}
              <Link href="/administracion/empresa" className="text-purple underline">Administración → Empresa</Link>;{" "}
              con el alta quedan cargadas las formas de pago.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
