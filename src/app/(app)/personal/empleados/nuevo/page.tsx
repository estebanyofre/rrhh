import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioEmpleado } from "@/components/personal/FormularioEmpleado";
import { crearContenedor } from "@/lib/container";
import { guardarEmpleado } from "./acciones";

export const metadata = { title: "Nuevo empleado" };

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
        <p className="rounded-lg border bg-surface p-5">
          Para crear un legajo tiene que haber una empresa configurada y opciones activas de unidad, categoría y forma de pago.
        </p>
      )}
    </section>
  );
}
