import { SinPermiso } from "@/components/acceso/SinPermiso";
import { BuscadorEmpleado } from "@/components/personal/BuscadorEmpleado";
import { Button } from "@/components/ui/button";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormularioLicencia } from "@/components/licencias/FormularioLicencia";
import { ListaLicencias } from "@/components/licencias/ListaLicencias";
import { crearContenedor } from "@/lib/container";
import { idDe, type EmpleadoId } from "@/domain/shared/Ids";
import { puedeCancelarLicenciaEnVista } from "@/application/licencias/ResolverLicencias";
import type { PestaniaRevisionLicencias } from "@/application/licencias/ResolverLicencias";
import { aprobarLicencia, cancelarLicencia, rechazarLicencia, solicitarLicencia } from "./acciones";

const PESTANIAS: readonly { id: PestaniaRevisionLicencias; etiqueta: string }[] = [
  { id: "pendientes", etiqueta: "Pendientes" },
  { id: "aprobadas", etiqueta: "Aprobadas" },
  { id: "historial", etiqueta: "Historial" },
];

export const metadata = { title: "Solicitudes de licencias" };

const fecha = (valor: string) => valor.split("-").reverse().join("/");

function empleadoIdParam(valor: string | string[] | undefined): EmpleadoId | null {
  return typeof valor === "string" && /^[1-9]\d*$/.test(valor) && Number.isSafeInteger(Number(valor))
    ? idDe<"Empleado">(Number(valor))
    : null;
}

export default async function SolicitudesLicenciasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { sesion, licencias } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("licencias:solicitar") && !actor?.permisos.has("licencias:aprobar") && !actor?.permisos.has("licencias:leer")) {
    return <SinPermiso />;
  }

  const parametros = await searchParams;
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const puedeCargar = actor.permisos.has("licencias:cargar");
  const puedeAprobar = actor.permisos.has("licencias:aprobar");
  const objetivo = puedeCargar ? empleadoIdParam(parametros.empleado) : null;
  const empleadoFormulario = objetivo ?? actor.empleadoId;
  const pestania: PestaniaRevisionLicencias = parametros.pestania === "aprobadas" || parametros.pestania === "historial"
    ? parametros.pestania
    : "pendientes";

  const [tipos, propias, revision] = await Promise.all([
    licencias.listarTiposLicencia(actor).catch(() => []),
    actor.empleadoId ? licencias.consultarLicenciasPropias(actor).catch(() => []) : Promise.resolve([]),
    puedeAprobar ? licencias.consultarLicenciasRevision(actor, pestania).catch(() => []) : Promise.resolve([]),
  ]);
  const tiposActivos = tipos.filter((t) => t.activa);
  const cancelablesDe = (lista: readonly { id: number; estado: string; desde: string }[]) =>
    lista.filter((l) => puedeCancelarLicenciaEnVista(l.estado, hoy, l.desde)).map((l) => l.id);

  const [anioHoy, mesHoy] = hoy.split("-").map(Number);
  const novedadDesde = typeof parametros.novedadDesde === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parametros.novedadDesde)
    ? parametros.novedadDesde
    : `${hoy.slice(0, 7)}-01`;
  const novedadHasta = typeof parametros.novedadHasta === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parametros.novedadHasta)
    ? parametros.novedadHasta
    : new Date(Date.UTC(anioHoy ?? 2026, mesHoy ?? 1, 0)).toISOString().slice(0, 10);
  const novedades = actor.permisos.has("licencias:administrar") && novedadHasta >= novedadDesde
    ? await licencias.consultarNovedadesInicioLicencias(actor, novedadDesde, novedadHasta)
    : [];

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Solicitudes de licencias"
        descripcion="Licencias diferenciadas de faltas y vacaciones: una licencia aprobada no genera falta ni descuento."
      />

      {puedeCargar && (
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
          <div className="min-w-56 flex-1">
            <BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado (carga autorizada)" proposito="licencias" />
          </div>
          <Button type="submit" variant="outline" className="min-h-11">Cargar para este empleado</Button>
        </form>
      )}

      {empleadoFormulario !== null && actor.permisos.has("licencias:solicitar") && (
        <section aria-labelledby="titulo-nueva-licencia" className="space-y-3">
          <h2 id="titulo-nueva-licencia" className="text-lg font-semibold text-text">
            {puedeCargar && objetivo !== null ? "Nueva licencia (carga autorizada)" : "Nueva solicitud"}
          </h2>
          <FormularioLicencia tipos={tiposActivos} empleadoId={Number(empleadoFormulario)} accion={solicitarLicencia} />
        </section>
      )}

      {actor.empleadoId && (
        <section aria-labelledby="titulo-mias" className="space-y-3">
          <h2 id="titulo-mias" className="text-lg font-semibold text-text">Mis licencias</h2>
          <ListaLicencias licencias={propias} modo="propias"
            cancelar={actor.permisos.has("licencias:solicitar") ? cancelarLicencia : undefined}
            cancelables={cancelablesDe(propias)} />
        </section>
      )}

      {puedeAprobar && (
        <section aria-labelledby="titulo-revision" className="space-y-3">
          <h2 id="titulo-revision" className="text-lg font-semibold text-text">Revisión</h2>
          <nav aria-label="Pestañas de revisión" className="flex gap-2">
            {PESTANIAS.map((p) => (
              <a key={p.id} href={`/licencias/solicitudes?pestania=${p.id}`}
                aria-current={pestania === p.id ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium ${
                  pestania === p.id ? "bg-dark text-surface" : "border border-border-control bg-surface text-text hover:bg-surface-2"
                }`}>
                {p.etiqueta}
              </a>
            ))}
          </nav>
          <ListaLicencias licencias={revision} modo="revision"
            aprobar={aprobarLicencia} rechazar={rechazarLicencia}
            cancelar={puedeCargar ? cancelarLicencia : undefined}
            cancelables={puedeCargar ? cancelablesDe(revision) : []} />
        </section>
      )}

      {actor.permisos.has("licencias:administrar") && (
        <section aria-labelledby="titulo-novedades" className="space-y-3">
          <h2 id="titulo-novedades" className="text-lg font-semibold text-text">Novedades de inicio (para el estudio)</h2>
          <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
            <div className="space-y-1">
              <Label htmlFor="novedad-desde">Desde</Label>
              <Input id="novedad-desde" name="novedadDesde" type="date" required defaultValue={novedadDesde} className="min-h-11" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="novedad-hasta">Hasta</Label>
              <Input id="novedad-hasta" name="novedadHasta" type="date" required defaultValue={novedadHasta} className="min-h-11" />
            </div>
            <Button type="submit" variant="outline" className="min-h-11">Consultar</Button>
          </form>
          {novedades.length === 0 ? (
            <p className="text-sm text-text-2">Sin licencias aprobadas que comiencen en ese período.</p>
          ) : (
            <ul className="divide-y rounded-lg border border-border bg-surface shadow-card">
              {novedades.map((n, i) => (
                <li key={`${n.legajo}-${n.desde}-${i}`} className="p-4 text-sm text-text">
                  <span className="font-medium">{n.apellido}, {n.nombres}</span> · {n.legajo} · {n.tipoNombre} ·{" "}
                  {fecha(n.desde)} al {fecha(n.hasta)} · {n.dias} días · {n.remunerada ? "remunerada" : "sin remunerar"}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}
