import Link from "next/link";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { DatosInicio, IndicadoresInicio, InicioPersonalVista } from "@/application/indicadores/InicioVista";
import { ETIQUETA_PERFIL } from "@/components/layout/perfil";
import { importePlanilla, periodoPlanilla } from "@/components/liquidacion/VistaPlanilla";
import { MonthPicker } from "@/components/ui/MonthPicker";

type Serie = { nombre: string; valores: (number | null)[]; color: string };
const numero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const panel = "rounded-lg border border-border bg-surface p-5 shadow-card";
const enlace = "font-medium text-purple underline";
const fecha = (iso: string) => iso.split("-").reverse().join("/");

function Grafico({ series }: { series: Serie[] }) {
  const valores = series.flatMap((serie) => serie.valores.filter((v): v is number => v !== null));
  if (valores.length < 2) return null;
  const minimo = Math.min(0, ...valores);
  const maximo = Math.max(1, ...valores);
  return (
    <svg viewBox="0 0 220 60" className="h-14 w-full" aria-hidden="true">
      {series.map(({ nombre, valores, color }) => (
        <g key={nombre} stroke={color} strokeWidth="2" fill="none">
          {valores.map((y, i) => {
            const anterior = valores[i - 1];
            if (y === null || anterior == null) return null;
            const x = (indice: number) => 4 + 212 * indice / Math.max(1, valores.length - 1);
            const alto = (valor: number) => 55 - 50 * (valor - minimo) / (maximo - minimo);
            return <line key={i} x1={x(i - 1)} y1={alto(anterior)} x2={x(i)} y2={alto(y)} />;
          })}
        </g>
      ))}
    </svg>
  );
}

function Tarjeta({ titulo, serie, mostrar, unidadCambio, fondo, href }: {
  titulo: string; serie: (number | null)[]; mostrar: (v: number | null) => string;
  unidadCambio?: string; fondo: string; href?: string;
}) {
  const valor = serie.at(-1) ?? null;
  const anterior = serie.at(-2) ?? null;
  const cambio = valor === null || anterior === null ? null : valor - anterior;
  return (
    <article className={`rounded-lg p-4 ${fondo}`}>
      <h2 className="text-sm font-semibold">{href ? <Link className={enlace} href={href}>{titulo}</Link> : titulo}</h2>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{mostrar(valor)}</p>
      {cambio !== null && <p className="text-sm">
        <span aria-label="Variación respecto al período anterior">
          {cambio > 0 ? "+" : ""}{numero.format(cambio)}{unidadCambio ? ` ${unidadCambio}` : ""}
        </span>
      </p>}
      <Grafico series={[{ nombre: titulo, valores: serie, color: "currentColor" }]} />
    </article>
  );
}

const colores = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
function Distribucion({ distribucion }: Pick<DatosInicio, "distribucion">) {
  const total = distribucion.reduce((suma, unidad) => suma + unidad.cantidad, 0);
  const segmentos: { id: number; color: string; inicio: number; porcion: number }[] = [];
  let inicio = 0;
  for (const [i, { id, cantidad }] of distribucion.entries()) {
    const porcion = total ? 100 * cantidad / total : 0;
    segmentos.push({ id, color: colores[i % colores.length]!, inicio, porcion });
    inicio += porcion;
  }
  return (
    <section className={panel}>
      <h2 className="font-semibold">Distribución por unidad de negocio</h2>
      {!total ? <p className="mt-2 text-sm">No hay empleados activos en el período.</p> : (
        <div className="mt-4 flex flex-wrap items-center gap-5">
          <svg viewBox="0 0 40 40" className="size-24" aria-hidden="true">
            {segmentos.map(({ id, color, inicio, porcion }) => <circle key={id} cx="20" cy="20" r="15.9"
              pathLength="100" fill="none" stroke={color} strokeWidth="6" strokeDasharray={`${porcion} ${100 - porcion}`}
              strokeDashoffset={-inicio} transform="rotate(-90 20 20)" />)}
          </svg>
          <ul className="space-y-1 text-sm">
            {distribucion.map(({ id, nombre, cantidad }, i) => <li key={id}>
              <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full" style={{ backgroundColor: colores[i % colores.length] }} />
              {nombre}: {numero.format(cantidad)}
            </li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

function InicioPersonal({ datos, usuario }: { datos?: InicioPersonalVista; usuario: ContextoUsuario }) {
  const { saldo, solicitudes, faltas, recibos } = datos ?? { saldo: null, solicitudes: [], faltas: [], recibos: [] };
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <section className={panel}>
        <h2 className="font-semibold">Mis vacaciones</h2>
        <p className="mt-2">{saldo === null ? "No hay un saldo disponible." : `${saldo} días disponibles`}</p>
        <ul className="my-2 space-y-1 text-sm">{solicitudes.map((s) => (
          <li key={s.id}>{fecha(s.desde)} a {fecha(s.hasta)} · {s.estado.toLowerCase()}</li>
        ))}</ul>
        {usuario.permisos.has("vacaciones:solicitar") && <Link className={enlace} href="/vacaciones/solicitudes">Solicitar vacaciones</Link>}
      </section>
      <section className={panel}>
        <h2 className="font-semibold">Mis últimas faltas</h2>
        {faltas.length === 0 ? <p className="mt-2">No hay faltas para mostrar.</p> : <ul className="mt-2 space-y-2 text-sm">
          {faltas.map((falta) => <li key={falta.id}>
            {fecha(falta.desde)} · {falta.titulo}
            {usuario.permisos.has("faltas:justificar") && ["SIN_JUSTIFICAR", "RECHAZADA"].includes(falta.estado) &&
              <> · <Link className={enlace} href={`/disciplina/faltas/${falta.id}`}>Justificar</Link></>}
          </li>)}
        </ul>}
      </section>
      <section className={panel}>
        <h2 className="font-semibold">Mis últimos recibos</h2>
        {recibos.length === 0 ? <p className="mt-2">No hay planillas pagadas para mostrar.</p> : (
          <ul className="mt-2 space-y-1 text-sm">{recibos.map((r) => <li key={r.id}>{periodoPlanilla(r)} · {importePlanilla(r.neto)}</li>)}</ul>
        )}
        {usuario.empleadoId && usuario.permisos.has("planilla:leer") &&
          <Link className={enlace} href="/miperfil/recibos">Mis recibos</Link>}
      </section>
    </div>
  );
}

export function Inicio({ usuario, datos, personal, mes, unidad, hoy, saludo = "Hola" }: {
  usuario: ContextoUsuario; datos?: DatosInicio & { indicadores: IndicadoresInicio };
  personal?: InicioPersonalVista; mes?: string; unidad?: number | null; hoy?: string; saludo?: string;
}) {
  const puede = (permiso: Parameters<typeof usuario.permisos.has>[0]) => usuario.permisos.has(permiso);
  const nombre = usuario.nombre.trim().split(/\s+/)[0] ?? usuario.nombre;
  const planilla = datos?.planilla;
  const planillaHref = planilla ? `/liquidacion/planillas/${planilla.id}` : "/liquidacion/planillas";
  const mayorMasa = Math.max(1, ...(datos?.indicadores.masa.map((m) => Math.abs(m.costo ?? 0)) ?? []));
  const faltasHref = `/disciplina/faltas?mes=${mes}&estado=PENDIENTE_REVISION`;
  const indicadoresHref = (bloque: string) => `/indicadores?mes=${mes}&bloque=${bloque}${unidad ? `&unidad=${unidad}` : ""}`;
  const pendientes = datos ? [
    { cantidad: datos.faltasPendientes, texto: "faltas por revisar", href: faltasHref },
    { cantidad: datos.vacacionesPendientes, texto: "solicitudes de vacaciones por aprobar", href: "/vacaciones/solicitudes" },
    { cantidad: planilla?.estado === "BORRADOR" && puede("planilla:generar") ? planilla.bloqueadas : null,
      texto: "líneas bloqueadas", href: `${planillaHref}?estado=bloqueadas` },
    { cantidad: datos.pagoIncompleto.length, texto: "empleados con datos de pago incompletos", href: "/personal/empleados?datosPago=incompletos" },
    { cantidad: datos.saldosPendientes, texto: "saldos de vacaciones sin calcular", href: "/vacaciones/configuracion" },
  ].filter(({ cantidad }) => cantidad && cantidad > 0) : [];
  return (
    <section aria-labelledby="titulo-inicio" className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-text-3">Inicio · <span>{usuario.perfil ? ETIQUETA_PERFIL[usuario.perfil] : "Super admin"}</span></p>
          <h1 id="titulo-inicio" className="mt-1 text-3xl font-semibold">{saludo}, {nombre}</h1>
          <p className="text-sm text-text-2">{hoy && `${fecha(hoy)} · `}{usuario.perfil === "EMPLEADO" ? "Tu resumen personal." : "Esto pasa hoy con tu gente."}</p>
        </div>
        {datos && <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">Período
            <MonthPicker name="mes" defaultValue={mes} required className="min-h-11 rounded border border-border-control bg-surface px-2" />
          </label>
          {usuario.perfil !== "JEFE_UNIDAD" && <label className="grid gap-1 text-sm">Unidad de negocio
            <select name="unidad" defaultValue={unidad ?? ""} className="min-h-11 rounded border border-border-control bg-surface px-2">
              <option value="">Todas</option>
              {datos.unidades.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </select>
          </label>}
          <button type="submit" className="min-h-11 rounded border border-border-control bg-surface px-3 text-sm font-medium">Ver resumen</button>
        </form>}
      </header>

      {usuario.perfil === "EMPLEADO" ? <InicioPersonal datos={personal} usuario={usuario} /> : datos && <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {puede("personal:leer") && <Tarjeta titulo="Empleados activos" fondo="bg-soft-pink"
            serie={datos.serie.map((s) => s.activos)} mostrar={(v) => v === null ? "—" : numero.format(v)} />}
          {puede("reportes:sueldos") && <Tarjeta titulo="Costo laboral del período" fondo="bg-lavender"
            serie={datos.indicadores.serie.map((s) => s.costo)} mostrar={importePlanilla} unidadCambio="ARS" href={indicadoresHref("sueldos")} />}
          {puede("reportes:disciplina") && <Tarjeta titulo="Ausentismo" fondo="bg-sky-blue" unidadCambio="pp"
            serie={datos.indicadores.serie.map((s) => s.ausentismo)} mostrar={(v) => v === null ? "—" : `${numero.format(v)} %`} href={indicadoresHref("disciplina")} />}
          {puede("faltas:revisar") && <Tarjeta titulo="Faltas por revisar" href={faltasHref}
            fondo={datos.faltasPendientes ? "bg-coral" : "bg-mint"} serie={[datos.faltasPendientes]}
            mostrar={(v) => v === null ? "—" : numero.format(v)} />}
          {(puede("planilla:generar") || puede("planilla:pagar")) && <article className="rounded-lg bg-soft-blue p-4">
            <h2 className="text-sm font-semibold"><Link href={planillaHref} className={enlace}>Planilla del período</Link></h2>
            <p className="mt-2 text-xl font-semibold">
              {planilla?.estado === "PAGADA" ? "Pagada" : planilla?.estado === "ENVIADA_A_FINANZAS" ? "Enviada a Finanzas"
                : planilla?.estado === "BORRADOR" ? "Borrador" : "Sin generar"}
            </p>
          </article>}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {puede("personal:leer") && <>
            <section className={panel}>
              <h2 className="font-semibold">Evolución del personal</h2>
              <Grafico series={[
                { nombre: "Activos", color: colores[0]!, valores: datos.serie.map((s) => s.activos) },
                { nombre: "Incorporaciones", color: colores[1]!, valores: datos.serie.map((s) => s.altas) },
                { nombre: "Bajas", color: colores[3]!, valores: datos.serie.map((s) => s.bajas) },
              ]} />
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer">Activos, incorporaciones y bajas · 12 meses</summary>
                <ul className="mt-2 space-y-1">{datos.serie.map((s) => <li key={s.mes}>
                  {s.mes.slice(0, 7)}: {s.activos} activos, {s.altas} incorporaciones y {s.bajas} bajas
                </li>)}</ul>
              </details>
            </section>
            <Distribucion distribucion={datos.distribucion} />
          </>}
          {puede("reportes:sueldos") && <section className={panel}>
            <h2 className="font-semibold">Masa salarial por unidad</h2>
            {datos.indicadores.masa.length === 0 ? <p className="mt-2 text-sm">Sin planilla pagada para el período.</p> :
              <ul className="mt-3 space-y-2 text-sm">{datos.indicadores.masa.map((s) => <li key={s.id}>
                <p>{datos.unidades.find((u) => u.id === s.id)?.nombre ?? "Unidad de negocio"}: {importePlanilla(s.costo)}</p>
                {s.costo !== null && <div aria-hidden="true" className="h-2 rounded bg-lavender" style={{
                  width: `${100 * Math.abs(s.costo) / mayorMasa}%`,
                }} />}
              </li>)}</ul>}
          </section>}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={panel}>
            <h2 className="font-semibold">Pendientes de acción</h2>
            {pendientes.length === 0 ? <p className="mt-2">Nada pendiente.</p> :
              <ul className="mt-2 space-y-2">{pendientes.map((p) =>
                <li key={p.href}><Link className={enlace} href={p.href}>{p.cantidad} {p.texto}</Link></li>)}</ul>}
          </section>
          <section className={panel}>
            <h2 className="font-semibold">Próximos</h2>
            {datos.proximos.length === 0 ? <p className="mt-2">No hay próximos eventos.</p> :
              <ul className="mt-2 space-y-2 text-sm">{datos.proximos.map((evento) => (
                <li key={`${evento.tipo}-${evento.fecha}-${evento.nombre}`}>
                  <time dateTime={evento.fecha}>{fecha(evento.fecha)}</time> · {evento.nombre} · {
                    evento.tipo === "VACACIONES" ? "Comienzan sus vacaciones" :
                      evento.tipo === "CUMPLEAÑOS" ? "Cumpleaños" : "Aniversario de ingreso"
                  }
                </li>
              ))}</ul>}
          </section>
        </div>
      </>}
      {puede("organizacion:administrar") && <Link href="/administracion/unidades" className={enlace}>Unidades de negocio</Link>}
    </section>
  );
}
