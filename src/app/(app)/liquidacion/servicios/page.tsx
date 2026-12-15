import { SinPermiso } from "@/components/acceso/SinPermiso";
import { BuscadorEmpleado } from "@/components/personal/BuscadorEmpleado";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";
import { crearContenedor } from "@/lib/container";
import { idDe, type EmpleadoId } from "@/domain/shared/Ids";
import { registrarPago } from "./acciones";

export const metadata = { title: "Servicios independientes" };

const fecha = (valor: string) => valor.split("-").reverse().join("/");
const moneda = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });

function empleadoIdParam(valor: string | string[] | undefined): EmpleadoId | null {
  return typeof valor === "string" && /^[1-9]\d*$/.test(valor) && Number.isSafeInteger(Number(valor))
    ? idDe<"Empleado">(Number(valor))
    : null;
}

/** TK-75 · UC-93 (RN-MIX-03): circuito separado de servicios independientes validados. */
export default async function ServiciosIndependientesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("servicios:registrar") && !actor?.permisos.has("servicios:leer")) return <SinPermiso />;

  const parametros = await searchParams;
  const errorParam = typeof parametros.error === "string" ? parametros.error : null;
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const desde = typeof parametros.desde === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parametros.desde)
    ? parametros.desde
    : `${hoy.slice(0, 7)}-01`;
  const hasta = typeof parametros.hasta === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parametros.hasta)
    ? parametros.hasta
    : hoy;
  const pagos = await liquidacion.listarPagosServicio(actor, desde, hasta);
  const objetivo = empleadoIdParam(parametros.empleado);
  const puedeRegistrar = actor.permisos.has("servicios:registrar");

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Servicios independientes"
        descripcion="Pagos a servicios validados, por fuera de la planilla de sueldos: sin aportes ni contribuciones, siempre con comprobante."
      />
      {errorParam && <Alerta>{errorParam}</Alerta>}

      {puedeRegistrar && (
        <>
          <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
            <div className="min-w-56 flex-1">
              <BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado con servicio validado" proposito="servicios" />
            </div>
            <Button type="submit" variant="outline" className="min-h-11">Elegir</Button>
          </form>

          {objetivo !== null && (
            <form action={registrarPago} className="space-y-4 rounded-lg border border-border bg-surface p-4 shadow-card">
              <input type="hidden" name="empleadoId" value={Number(objetivo)} />
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="pago-fecha">Fecha</Label>
                  <DatePicker id="pago-fecha" name="fecha" required defaultValue={hoy} className="min-h-11" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pago-importe">Importe ($)</Label>
                  <Input id="pago-importe" name="importe" type="number" min="0.01" step="0.01" required className="min-h-11" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pago-concepto">Concepto del servicio</Label>
                  <Input id="pago-concepto" name="concepto" type="text" required className="min-h-11" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pago-tipo">Tipo de comprobante</Label>
                  <Input id="pago-tipo" name="comprobanteTipo" type="text" required className="min-h-11" placeholder="P. ej. FACTURA_C" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pago-numero">Número de comprobante</Label>
                  <Input id="pago-numero" name="comprobanteNumero" type="text" required className="min-h-11" />
                </div>
              </div>
              <Button type="submit" className="min-h-11">Registrar pago</Button>
            </form>
          )}
        </>
      )}

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="space-y-1">
          <Label htmlFor="rango-desde">Desde</Label>
          <DatePicker id="rango-desde" name="desde" required defaultValue={desde} className="min-h-11" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="rango-hasta">Hasta</Label>
          <DatePicker id="rango-hasta" name="hasta" required defaultValue={hasta} className="min-h-11" />
        </div>
        <Button type="submit" variant="outline" className="min-h-11">Consultar</Button>
      </form>

      {pagos.length === 0 ? (
        <p className="text-sm text-text-2">Sin pagos de servicios en ese período.</p>
      ) : (
        <ul className="divide-y rounded-lg border border-border bg-surface shadow-card">
          {pagos.map((pago) => (
            <li key={pago.id} className="p-4 text-sm text-text">
              <span className="font-medium">{pago.empleado}</span> · legajo {pago.legajo} · {fecha(pago.fecha)} ·{" "}
              {moneda.format(pago.importeCentavos / 100)} · {pago.concepto} · {pago.comprobanteTipo} {pago.comprobanteNumero}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
