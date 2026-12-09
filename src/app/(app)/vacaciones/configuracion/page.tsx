import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormularioEscala } from "@/components/vacaciones/FormularioEscala";
import { FormularioSaldos } from "@/components/vacaciones/FormularioSaldos";
import { ListaSaldos } from "@/components/vacaciones/ListaSaldos";
import { crearContenedor } from "@/lib/container";
import { calcularSaldos, guardarEscala } from "./acciones";

export const metadata = { title: "Saldos y escala" };

function anioActual(): number {
  return Number(new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
  }).format(new Date()));
}

export default async function ConfiguracionVacacionesPage({ searchParams }: Pick<PageProps<"/vacaciones/configuracion">, "searchParams">) {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:administrar")) return <SinPermiso />;

  const parametros = await searchParams;
  const anio = anioActual();
  const solicitado = Number(parametros.periodo);
  const periodo = Number.isInteger(solicitado) && solicitado >= 1900 && solicitado <= 32767 ? solicitado : anio;
  const anios = [...new Set([periodo, ...Array.from({ length: 12 }, (_, indice) => anio + 1 - indice)])]
    .sort((a, b) => b - a);

  const [configuracion, saldos] = await Promise.all([
    vacaciones.consultarEscala(actor),
    vacaciones.consultarSaldos(actor, periodo),
  ]);

  return (
    <section className="mx-auto max-w-6xl space-y-8">
      <h1 className="text-[28px] font-semibold">Saldos y escala</h1>
      {configuracion ? (
        <>
          <section aria-labelledby="titulo-saldos" className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <h2 id="titulo-saldos" className="text-xl font-semibold">Saldos del período</h2>
                <p className="text-sm text-text-2">Días que corresponden, usados y pendientes de cada empleado.</p>
              </div>
              <form method="get" className="flex items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor="periodo">Período</Label>
                  <select id="periodo" name="periodo" defaultValue={String(periodo)}
                    className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm">
                    {anios.map((anio) => <option key={anio} value={anio}>{anio}</option>)}
                  </select>
                </div>
                <Button type="submit" variant="outline" className="min-h-11">Ver período</Button>
              </form>
            </div>
            <FormularioSaldos periodo={periodo} accion={calcularSaldos} />
            <ListaSaldos saldos={saldos} periodo={periodo} />
          </section>

          <section aria-labelledby="titulo-escala" className="space-y-4">
            <div className="space-y-1">
              <h2 id="titulo-escala" className="text-xl font-semibold">Escala de antigüedad</h2>
              <p className="text-sm text-text-2">Tramos de días de vacaciones según los años cumplidos al 31 de diciembre.</p>
            </div>
            <FormularioEscala accion={guardarEscala} inicial={configuracion.escala
              .map(({ aniosDesde, aniosHasta, dias }) => `${aniosDesde},${aniosHasta ?? ""},${dias}`).join("\n")} />
          </section>
        </>
      ) : <p>No hay una empresa única configurada.</p>}
    </section>
  );
}
