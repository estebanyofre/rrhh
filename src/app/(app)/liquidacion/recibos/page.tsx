import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearContenedor } from "@/lib/container";
import { emitirRecibo, registrarEntrega } from "./acciones";

export const metadata = { title: "Recibos de haberes" };

const fecha = (valor: string) => valor.split("-").reverse().join("/");

const selectClase = "min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm";

export default async function RecibosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("recibos:emitir")) return <SinPermiso />;

  const parametros = await searchParams;
  const errorParam = typeof parametros.error === "string" ? parametros.error : null;
  const anioParam = typeof parametros.anio === "string" && /^\d{4}$/.test(parametros.anio) ? Number(parametros.anio) : null;
  const mesParam = typeof parametros.mes === "string" && /^(0?[1-9]|1[0-2])$/.test(parametros.mes) ? Number(parametros.mes) : null;
  const lineas = await liquidacion.listarLineasEmitibles(actor, anioParam, mesParam);

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Recibos de haberes"
        descripcion="Emisión versionada desde cada línea pagada y registro de entregas. El documento emitido no cambia aunque la planilla quede intacta."
      />
      {errorParam && <Alerta>{errorParam}</Alerta>}

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="space-y-1">
          <Label htmlFor="filtro-anio">Año</Label>
          <Input id="filtro-anio" name="anio" type="number" min="1900" step="1" defaultValue={anioParam ?? ""} className="min-h-11 w-28" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="filtro-mes">Mes</Label>
          <Input id="filtro-mes" name="mes" type="number" min="1" max="12" step="1" defaultValue={mesParam ?? ""} className="min-h-11 w-24" />
        </div>
        <Button type="submit" variant="outline" className="min-h-11">Filtrar</Button>
      </form>

      {lineas.length === 0 ? (
        <p className="text-sm text-text-2">Sin líneas pagadas para ese período.</p>
      ) : (
        <ul className="divide-y rounded-lg border border-border bg-surface shadow-card">
          {lineas.map((linea) => (
            <li key={linea.lineaId} className="space-y-2 p-4">
              <p className="font-semibold text-text">
                {linea.empleado} <span className="font-normal text-text-2">· legajo {linea.legajo} · {String(linea.mes).padStart(2, "0")}/{linea.anio} · pago {fecha(linea.pagadaEn)}</span>
              </p>
              {linea.version === null ? (
                <form action={emitirRecibo}>
                  <input type="hidden" name="lineaId" value={linea.lineaId} />
                  <Button type="submit" size="sm" className="min-h-9">Emitir recibo</Button>
                </form>
              ) : (
                <>
                  <p className="text-sm text-text-2">
                    Versión {linea.version} · huella {linea.huella?.slice(0, 12)} · {linea.entregas} entrega(s) registrada(s)
                  </p>
                  <form action={registrarEntrega} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="reciboId" value={linea.reciboId ?? ""} />
                    <div className="space-y-1">
                      <Label htmlFor={`medio-${linea.lineaId}`}>Medio</Label>
                      <select id={`medio-${linea.lineaId}`} name="medio" className={selectClase} defaultValue="PAPEL">
                        <option value="PAPEL">Papel</option>
                        <option value="CORREO">Correo</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`firma-${linea.lineaId}`}>Firma</Label>
                      <select id={`firma-${linea.lineaId}`} name="firmaModalidad" className={selectClase} defaultValue="SIN_FIRMA">
                        <option value="SIN_FIRMA">Sin firma</option>
                        <option value="ESCRITA">Escrita</option>
                      </select>
                    </div>
                    <div className="min-w-48 flex-1 space-y-1">
                      <Label htmlFor={`incidencia-${linea.lineaId}`}>Incidencia (opcional)</Label>
                      <Input id={`incidencia-${linea.lineaId}`} name="incidencia" type="text" className="min-h-11" />
                    </div>
                    <Button type="submit" variant="outline" size="sm" className="min-h-9">Registrar entrega</Button>
                  </form>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
