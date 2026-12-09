import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { ListaHorarios } from "@/components/liquidacion/ListaHorarios";
import { crearContenedor } from "@/lib/container";
import { cargarHoras } from "./acciones";

export const metadata = { title: "Horas trabajadas" };

export default async function HorasPage({ searchParams }: Pick<PageProps<"/liquidacion/horas">, "searchParams">) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("horas:cargar")) return <SinPermiso />;

  const parametros = await searchParams;
  const hoyBaires = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const actual = { anio: Number(hoyBaires.slice(0, 4)), mes: Number(hoyBaires.slice(5, 7)) };
  const encontrado = typeof parametros.periodo === "string" ? /^(\d{4})-(\d{2})$/.exec(parametros.periodo) : null;
  const anio = encontrado && Number(encontrado[2]) >= 1 && Number(encontrado[2]) <= 12 ? Number(encontrado[1]) : actual.anio;
  const mes = encontrado && Number(encontrado[2]) >= 1 && Number(encontrado[2]) <= 12 ? Number(encontrado[2]) : actual.mes;

  const empleados = await liquidacion.consultarHorariosPeriodo(actor, anio, mes);

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Horas trabajadas"
        descripcion="Una carga por empleado por hora y período; recargar reemplaza la anterior."
      />
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="space-y-1">
          <Label htmlFor="horas-periodo">Período</Label>
          <input id="horas-periodo" name="periodo" type="month" required
            defaultValue={`${anio}-${String(mes).padStart(2, "0")}`}
            className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm" />
        </div>
        <Button type="submit" variant="outline" className="min-h-11">Ver período</Button>
      </form>
      <ListaHorarios empleados={empleados} anio={anio} mes={mes} accion={cargarHoras} />
    </section>
  );
}
