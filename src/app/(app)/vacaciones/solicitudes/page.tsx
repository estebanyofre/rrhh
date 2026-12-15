import { SinPermiso } from "@/components/acceso/SinPermiso";
import { BuscadorEmpleado } from "@/components/personal/BuscadorEmpleado";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/DatePicker";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { FormularioSolicitud } from "@/components/vacaciones/FormularioSolicitud";
import { ListaSolicitudes } from "@/components/vacaciones/ListaSolicitudes";
import { ListaRevisionSolicitudes } from "@/components/vacaciones/ListaRevisionSolicitudes";
import { crearContenedor } from "@/lib/container";
import { idDe, type EmpleadoId } from "@/domain/shared/Ids";
import { puedeCancelarEnVista, type PestaniaRevision } from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import { aprobarSolicitud, cancelarSolicitud, consultarCobertura, rechazarSolicitud, solicitarVacaciones } from "./acciones";

const PESTANIAS: readonly { id: PestaniaRevision; etiqueta: string }[] = [
  { id: "pendientes", etiqueta: "Pendientes" },
  { id: "aprobadas", etiqueta: "Aprobadas" },
  { id: "historial", etiqueta: "Historial" },
];

export const metadata = { title: "Solicitudes de vacaciones" };

function empleadoIdParam(valor: string | string[] | undefined): EmpleadoId | null {
  return typeof valor === "string" && /^[1-9]\d*$/.test(valor) && Number.isSafeInteger(Number(valor))
    ? idDe<"Empleado">(Number(valor))
    : null;
}

export default async function SolicitudesVacacionesPage({ searchParams }: Pick<PageProps<"/vacaciones/solicitudes">, "searchParams">) {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:solicitar") && !actor?.permisos.has("vacaciones:aprobar")) return <SinPermiso />;

  const parametros = await searchParams;
  const esEmpleado = actor.perfil === "EMPLEADO";
  const objetivo = esEmpleado ? null : empleadoIdParam(parametros.empleado);
  const pestania: PestaniaRevision = parametros.pestania === "aprobadas" || parametros.pestania === "historial"
    ? parametros.pestania
    : "pendientes";
  const puedeAprobar = actor.permisos.has("vacaciones:aprobar");
  const [datos, revision] = await Promise.all([
    vacaciones.consultarVacacionesEmpleado(actor, objetivo),
    puedeAprobar ? vacaciones.consultarSolicitudesRevision(actor, pestania) : Promise.resolve([]),
  ]);
  const puedePedir = actor.permisos.has("vacaciones:solicitar") && datos !== null;
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  // TK-71 · RN-VAC-18: rango por defecto = mes en curso.
  const [anioHoy, mesHoy] = hoy.split("-").map(Number);
  const novedadDesde = typeof parametros.novedadDesde === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parametros.novedadDesde)
    ? parametros.novedadDesde
    : `${hoy.slice(0, 7)}-01`;
  const novedadHasta = typeof parametros.novedadHasta === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parametros.novedadHasta)
    ? parametros.novedadHasta
    : new Date(Date.UTC(anioHoy ?? 2026, mesHoy ?? 1, 0)).toISOString().slice(0, 10);
  const novedadesInicio = actor.permisos.has("vacaciones:administrar") && novedadHasta >= novedadDesde
    ? await vacaciones.consultarNovedadesInicio(actor, { desde: novedadDesde, hasta: novedadHasta })
    : [];
  const puedeCancelar = (solicitud: { estado: string; desde: string }) =>
    puedeCancelarEnVista(actor, solicitud, hoy);

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Solicitudes de vacaciones"
        descripcion={datos
          ? `${datos.empleado.apellido}, ${datos.empleado.nombres} · legajo ${datos.empleado.legajo}`
          : "Elegí un empleado para ver sus saldos y solicitudes."}
      />

      {!esEmpleado && (
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
          <div className="min-w-56 flex-1">
            <BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="vacaciones"
              valorInicial={datos ? { ...datos.empleado, id: String(datos.empleado.id) } : null} />
          </div>
          <Button type="submit" variant="outline" className="min-h-11">Ver empleado</Button>
        </form>
      )}

      {datos ? (
        <>
          <section aria-labelledby="titulo-nueva-solicitud" className="space-y-4">
            <div className="space-y-1">
              <h2 id="titulo-nueva-solicitud" className="text-xl font-semibold">Nueva solicitud</h2>
              <p className="text-sm text-text-2">
                El goce va del 1 de octubre al 30 de abril, con tramos de al menos 7 días corridos.
                Fuera de eso hace falta una excepción documentada (mutuo acuerdo o convenio).
              </p>
            </div>
            {puedePedir ? (
              <FormularioSolicitud
                empleadoId={Number(datos.empleado.id)}
                saldos={datos.saldos.filter((saldo) => saldo.disponible)}
                accion={solicitarVacaciones}
                consultarCobertura={consultarCobertura}
              />
            ) : (
              <p className="rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
                Tu perfil puede ver las solicitudes, pero no pedir vacaciones.
              </p>
            )}
          </section>
          <section aria-labelledby="titulo-solicitudes" className="space-y-4">
            <h2 id="titulo-solicitudes" className="text-xl font-semibold">Solicitudes</h2>
            <ListaSolicitudes solicitudes={datos.solicitudes} cancelar={cancelarSolicitud} puedeCancelar={puedeCancelar} />
          </section>
        </>
      ) : (
        <p className="rounded-lg border border-border bg-surface p-10 text-center text-sm text-text-2 shadow-card">
          {esEmpleado
            ? "Todavía no tenés un legajo vinculado a tu usuario."
            : objetivo
              ? "No se encontraron los saldos de ese empleado."
              : "Elegí un empleado para ver sus saldos y solicitudes."}
        </p>
      )}

      {puedeAprobar && (
        <section aria-labelledby="titulo-revision" className="space-y-4">
          <div className="space-y-1">
            <h2 id="titulo-revision" className="text-xl font-semibold">Revisión de solicitudes</h2>
            <p className="text-sm text-text-2">Las solicitudes dentro de tu alcance, para aprobar o rechazar.</p>
          </div>
          <nav aria-label="Pestañas de revisión" className="flex flex-wrap gap-2">
            {PESTANIAS.map(({ id, etiqueta }) => {
              const href = `/vacaciones/solicitudes?pestania=${id}${objetivo ? `&empleado=${objetivo}` : ""}`;
              return (
                <a key={id} href={href} aria-current={pestania === id ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium ${
                    pestania === id ? "bg-primary text-primary-foreground" : "border border-border bg-surface text-text hover:bg-surface-2"
                  }`}>
                  {etiqueta}
                </a>
              );
            })}
          </nav>
          <ListaRevisionSolicitudes solicitudes={revision} pestania={pestania}
            aprobar={aprobarSolicitud} rechazar={rechazarSolicitud} />
        </section>
      )}

      {actor.permisos.has("vacaciones:administrar") && (
        <SeccionNovedadesInicio desde={novedadDesde} hasta={novedadHasta} novedades={novedadesInicio} />
      )}
    </section>
  );
}

const fechaCorta = (valor: string) => valor.split("-").reverse().join("/");

type NovedadInicio = {
  empleadoId: number; legajo: string; apellido: string; nombres: string;
  anioPeriodo: number; desde: string; hasta: string; dias: number;
};

function SeccionNovedadesInicio({ desde, hasta, novedades }: {
  readonly desde: string;
  readonly hasta: string;
  readonly novedades: readonly NovedadInicio[];
}) {
  return (
    <section aria-labelledby="titulo-novedades-inicio" className="space-y-4">
      <div className="space-y-1">
        <h2 id="titulo-novedades-inicio" className="text-xl font-semibold">Novedades de inicio de goce</h2>
        <p className="text-sm text-text-2">
          Vacaciones aprobadas que comienzan en el período, para pagar la retribución al inicio (RN-VAC-18).
        </p>
      </div>
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
        <input type="hidden" name="pestania" value="pendientes" />
        <div className="space-y-1">
          <label htmlFor="novedad-desde" className="text-sm font-medium">Desde</label>
          <DatePicker id="novedad-desde" name="novedadDesde" defaultValue={desde} required
            className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm" />
        </div>
        <div className="space-y-1">
          <label htmlFor="novedad-hasta" className="text-sm font-medium">Hasta</label>
          <DatePicker id="novedad-hasta" name="novedadHasta" defaultValue={hasta} required
            className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm" />
        </div>
        <Button type="submit" variant="outline" className="min-h-11">Consultar</Button>
      </form>
      {novedades.length === 0 ? (
        <p className="text-sm text-text-2">No hay inicios de goce en ese período.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-surface">
          <table className="w-full text-left text-sm" aria-label="Novedades de inicio de goce">
            <thead>
              <tr className="border-b text-text-2">
                <th className="px-4 py-3 font-medium">Legajo</th>
                <th className="px-4 py-3 font-medium">Empleado</th>
                <th className="px-4 py-3 font-medium">Período</th>
                <th className="px-4 py-3 font-medium">Desde</th>
                <th className="px-4 py-3 font-medium">Hasta</th>
                <th className="px-4 py-3 font-medium">Días</th>
              </tr>
            </thead>
            <tbody>
              {novedades.map((novedad, indice) => (
                <tr key={`${novedad.empleadoId}-${novedad.desde}-${indice}`} className="border-b last:border-0">
                  <td className="px-4 py-3">{novedad.legajo}</td>
                  <td className="px-4 py-3">{novedad.apellido}, {novedad.nombres}</td>
                  <td className="px-4 py-3">{novedad.anioPeriodo}</td>
                  <td className="px-4 py-3">{fechaCorta(novedad.desde)}</td>
                  <td className="px-4 py-3">{fechaCorta(novedad.hasta)}</td>
                  <td className="px-4 py-3">{novedad.dias}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
