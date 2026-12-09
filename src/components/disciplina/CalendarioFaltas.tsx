import Link from "next/link";
import type { FaltaDelMes } from "@/application/disciplina/FaltaDelMes";

const dias = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const tituloMes = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });

export function CalendarioFaltas({ mes, faltas, puedeAbrirDetalle }: {
  mes: string; faltas: readonly FaltaDelMes[]; puedeAbrirDetalle: boolean;
}) {
  const primero = new Date(`${mes}-01T00:00:00Z`);
  const siguiente = new Date(primero);
  siguiente.setUTCMonth(siguiente.getUTCMonth() + 1);
  const anterior = new Date(primero);
  anterior.setUTCMonth(anterior.getUTCMonth() - 1);
  const cantidad = (siguiente.getTime() - primero.getTime()) / 86_400_000;
  const margen = (primero.getUTCDay() + 6) % 7;
  const semanas = Array.from({ length: Math.ceil((margen + cantidad) / 7) }, (_, semana) =>
    dias.map((_, columna) => semana * 7 + columna - margen + 1));

  return (
    <section className="space-y-3" aria-labelledby="titulo-calendario-faltas">
      <h2 id="titulo-calendario-faltas" className="text-xl font-semibold">Calendario mensual</h2>
      <nav aria-label="Mes del calendario" className="flex flex-wrap gap-4 text-sm text-purple">
        {mes !== "1000-01" && <Link href={`?mes=${anterior.toISOString().slice(0, 7)}`}>Mes anterior</Link>}
        {mes !== "9999-12" && <Link href={`?mes=${siguiente.toISOString().slice(0, 7)}`}>Mes siguiente</Link>}
      </nav>
      {!faltas.length && <p>No hay faltas visibles en este mes.</p>}
      <div className="overflow-x-auto rounded-lg border bg-surface" tabIndex={0} role="region" aria-label="Cuadrícula mensual de faltas">
        <table className="w-full min-w-[48rem] table-fixed border-collapse text-sm">
          <caption className="p-3 text-left font-semibold capitalize">{tituloMes.format(primero)}</caption>
          <thead><tr>{dias.map((dia) => <th scope="col" key={dia} className="border p-2">{dia}</th>)}</tr></thead>
          <tbody>
            {semanas.map((semana) => (
              <tr key={semana[0]}>
                {semana.map((dia) => {
                  const fecha = `${mes}-${String(dia).padStart(2, "0")}`;
                  return (
                    <td key={dia} className="h-16 border p-2 align-top">
                      {dia >= 1 && dia <= cantidad && (
                        <>
                          <time dateTime={fecha} className="font-medium">{dia}</time>
                          <ul className="space-y-1">
                            {faltas.filter(({ desde, hasta }) => desde <= fecha && hasta >= fecha).map(({ id, nombre, tipo }) => (
                              <li key={id} className="break-words rounded bg-lavender p-1">
                                {puedeAbrirDetalle
                                  ? <Link href={`/disciplina/faltas/${id}`} className="underline">{`${nombre} · ${tipo}`}</Link>
                                  : `${nombre} · ${tipo}`}
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
