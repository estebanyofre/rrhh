import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioHorario, type DefinicionHorario } from "@/components/personal/FormularioHorario";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { agregarExcepcionHorario, guardarHorario, previsualizarHorario } from "./acciones";

export const metadata = { title: "Configurar horario" };

export default async function HorarioPage({ params }: PageProps<"/personal/empleados/[id]/horario">) {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const vista = await personal.consultarHorario(actor, idDe<"Empleado">(id));
  if (!vista) notFound();
  const vigente = vista.vigencias.find((vigencia) => vigencia.vigenteHasta === null);
  const inicial: DefinicionHorario = vigente ? {
    semanasCiclo: vigente.semanasCiclo,
    reglasSemanales: vigente.reglasSemanales,
    reglasMensuales: vigente.reglasMensuales,
    excepciones: vigente.excepciones,
  } : { semanasCiclo: 1, reglasSemanales: [], reglasMensuales: [], excepciones: [] };
  const ruta = `/personal/empleados/${id}`;

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <Link href={ruta} className="text-sm text-purple underline">Volver al legajo</Link>
      <header className="space-y-1">
        <p className="text-sm text-text-2">Legajo {vista.legajo}</p>
        <h1 className="text-[28px] font-semibold">Horario de {vista.nombreCompleto}</h1>
        {vigente
          ? <p className="text-sm text-text-2">Editando a partir del horario vigente desde <time dateTime={vigente.vigenteDesde}>{vigente.vigenteDesde.split("-").reverse().join("/")}</time>. Guardar crea una nueva vigencia y cierra la actual el día previo.</p>
          : <p className="text-sm text-text-2">Este legajo no tiene horario configurado: las horas se cargan manualmente hasta que guardes uno.</p>}
      </header>
      <FormularioHorario
        accion={guardarHorario.bind(null, id)}
        previsualizar={previsualizarHorario.bind(null, id)}
        inicial={inicial}
        vigenteDesdeInicial=""
        motivoInicial={vigente?.motivo ?? ""}
      />
    </section>
  );
}
