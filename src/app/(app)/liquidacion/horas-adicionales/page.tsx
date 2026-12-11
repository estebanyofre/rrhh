import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioHorasAdicionales } from "@/components/liquidacion/FormularioHorasAdicionales";
import { crearContenedor } from "@/lib/container";
import { detalleHorasAdicionales, guardarHorasAdicionales } from "./acciones";

export const metadata = { title: "Horas adicionales" };

export default async function HorasAdicionalesPage() {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("horas:cargar")) return <SinPermiso />;

  const empleados = await personal.listarEmpleados(actor);

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-[28px] font-semibold">Horas adicionales</h1>
        <p className="text-sm text-text-2">
          Cargas por empleado y fecha, con motivo y auditoría. Sin efecto en el sueldo y sin estado de aprobación
          hasta que una regla aprobada lo defina (M2.3/M4).
        </p>
      </header>
      <FormularioHorasAdicionales accion={guardarHorasAdicionales} consultar={detalleHorasAdicionales} empleados={empleados} />
    </section>
  );
}
