import Link from "next/link";
import { notFound } from "next/navigation";
import { CAMPOS_OPCIONALES_EMPLEADO } from "@/application/personal/DatosOpcionalesEmpleado";
import { FormularioEmpleado } from "@/components/personal/FormularioEmpleado";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarEdicionEmpleado } from "./acciones";

export const metadata = { title: "Editar datos del legajo" };

export default async function EditarEmpleadoPage({ params }: PageProps<"/personal/empleados/[id]/editar">) {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const datos = await personal.datosEditablesEmpleado(actor, idDe<"Empleado">(id));
  if (!datos) notFound();
  const { nombres, apellido, dni } = datos;

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href={`/personal/empleados/${id}?vista=datos`} className="text-sm text-purple underline">Volver al legajo</Link>
      <h1 id="titulo-alta-empleado" className="text-[28px] font-semibold">Editar datos del legajo</h1>
      <p className="text-sm text-text-2">
        Para la jornada programada,{" "}
        <Link href={`/personal/empleados/${id}/horario`} className="text-purple underline">configurar el horario</Link>{" "}
        de este legajo (UC-41): vigencias, ciclo, reglas mensuales, excepciones y vista previa por fecha.
      </p>
      <FormularioEmpleado accion={guardarEdicionEmpleado.bind(null, id)} inicial={{
        nombres, apellido, dni,
        ...Object.fromEntries(CAMPOS_OPCIONALES_EMPLEADO.map((campo) => [campo, datos[campo] ?? ""])),
      }} />
    </section>
  );
}
