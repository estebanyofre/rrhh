import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioRegistroFalta } from "@/components/disciplina/FormularioRegistroFalta";
import { CalendarioFaltas } from "@/components/disciplina/CalendarioFaltas";
import { crearContenedor } from "@/lib/container";
import { guardarFalta } from "./acciones";

export const metadata = { title: "Faltas" };

export default async function FaltasPage({ searchParams }: PageProps<"/disciplina/faltas">) {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("disciplina:leer")) return <SinPermiso />;
  const { mes: solicitado, borrada } = await searchParams;
  const mes = typeof solicitado === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(solicitado)
    ? solicitado
    : new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()).slice(0, 7);
  const [faltas, opciones] = await Promise.all([
    disciplina.listarFaltasMes(actor, `${mes}-01`),
    actor.permisos.has("faltas:registrar") ? disciplina.opcionesRegistrarFalta(actor) : null,
  ]);
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-[28px] font-semibold">Faltas</h1>
      {borrada === "1" && <p role="status">Falta borrada.</p>}
      {opciones && (
        opciones.empleados.length && opciones.tipos.length
          ? <FormularioRegistroFalta empleados={opciones.empleados} tipos={opciones.tipos} accion={guardarFalta} />
          : <p>No hay legajos o tipos de falta disponibles para registrar.</p>
      )}
      <CalendarioFaltas mes={mes} faltas={faltas} puedeAbrirDetalle={actor.perfil === "RRHH" ||
        actor.perfil === "JEFE_UNIDAD" || actor.permisos.has("faltas:justificar")} />
    </section>
  );
}
