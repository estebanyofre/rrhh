import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MonthPicker } from "@/components/ui/MonthPicker";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { CalendarioVacaciones } from "@/components/vacaciones/CalendarioVacaciones";
import { crearContenedor } from "@/lib/container";
import { idDe, type UnidadNegocioId } from "@/domain/shared/Ids";

export const metadata = { title: "Calendario de vacaciones" };

const NOMBRES_MES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
] as const;

function diasDelMes(anio: number, mes: number): string[] {
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const prefijo = `${anio}-${String(mes).padStart(2, "0")}`;
  return Array.from({ length: ultimo }, (_, i) => `${prefijo}-${String(i + 1).padStart(2, "0")}`);
}

function mesParam(valor: string | string[] | undefined, actual: { anio: number; mes: number }): { anio: number; mes: number } {
  if (typeof valor !== "string") return actual;
  const encontrado = /^(\d{4})-(\d{2})$/.exec(valor);
  if (!encontrado) return actual;
  const anio = Number(encontrado[1]);
  const mes = Number(encontrado[2]);
  return mes >= 1 && mes <= 12 && anio >= 1900 ? { anio, mes } : actual;
}

function unidadParam(valor: string | string[] | undefined): UnidadNegocioId | null {
  return typeof valor === "string" && /^[1-9]\d*$/.test(valor) && Number.isSafeInteger(Number(valor))
    ? idDe<"UnidadNegocio">(Number(valor))
    : null;
}

export default async function CalendarioVacacionesPage({ searchParams }: Pick<PageProps<"/vacaciones/calendario">, "searchParams">) {
  const { sesion, personal, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:leer")
    || actor.perfil === null || !["ADMIN", "RRHH", "FINANZAS", "JEFE_UNIDAD"].includes(actor.perfil)) return <SinPermiso />;

  const parametros = await searchParams;
  const hoyBaires = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const actual = { anio: Number(hoyBaires.slice(0, 4)), mes: Number(hoyBaires.slice(5, 7)) };
  const { anio, mes } = mesParam(parametros.mes, actual);
  const dias = diasDelMes(anio, mes);
  const unidad = unidadParam(parametros.unidad);
  const [opciones, calendario] = await Promise.all([
    personal.filtrosEmpleados(actor).catch(() => ({ unidades: [], categorias: [] })),
    vacaciones.consultarCalendario(actor, dias[0] ?? "", dias[dias.length - 1] ?? "", unidad),
  ]);

  const anterior = mes === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: mes - 1 };
  const siguiente = mes === 12 ? { anio: anio + 1, mes: 1 } : { anio, mes: mes + 1 };
  const hrefMes = ({ anio: a, mes: m }: { anio: number; mes: number }) =>
    `/vacaciones/calendario?mes=${a}-${String(m).padStart(2, "0")}${unidad ? `&unidad=${unidad}` : ""}`;

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Calendario de vacaciones"
        descripcion={`${NOMBRES_MES[mes - 1]} ${anio} · aprobadas en verde, solicitadas en amarillo`}
        accion={(
          <div className="flex items-center gap-1">
            <Link href={hrefMes(anterior)} aria-label="Mes anterior"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-surface text-text hover:bg-surface-2">
              <ChevronLeft size={18} aria-hidden="true" />
            </Link>
            <Link href={hrefMes(siguiente)} aria-label="Mes siguiente"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-surface text-text hover:bg-surface-2">
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          </div>
        )}
      />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="space-y-1">
          <Label htmlFor="calendario-mes">Mes</Label>
          <MonthPicker id="calendario-mes" name="mes" required defaultValue={`${anio}-${String(mes).padStart(2, "0")}`}
            className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm" />
        </div>
        <div className="min-w-48 flex-1 space-y-1">
          <Label htmlFor="calendario-unidad">Unidad de negocio</Label>
          <select id="calendario-unidad" name="unidad" defaultValue={unidad ? String(unidad) : ""}
            className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
            <option value="">Todas</option>
            {opciones.unidades.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        </div>
        <Button type="submit" variant="outline" className="min-h-11">Ver mes</Button>
      </form>

      {calendario ? (
        <CalendarioVacaciones dias={dias} solicitudes={calendario.solicitudes} ausenciasPorDia={calendario.ausenciasPorDia} />
      ) : (
        <p className="rounded-lg border border-border bg-surface p-10 text-center text-sm text-text-2 shadow-card">
          No tenés acceso al calendario de vacaciones.
        </p>
      )}
    </section>
  );
}
