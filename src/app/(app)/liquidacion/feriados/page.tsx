import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { CalendarioFeriados } from "@/components/liquidacion/CalendarioFeriados";
import { ConfirmacionMasivaFeriados } from "@/components/liquidacion/ConfirmacionMasivaFeriados";
import { ImportacionFeriados } from "@/components/liquidacion/ImportacionFeriados";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearContenedor } from "@/lib/container";
import {
  confirmarImportacionFeriados, confirmarMasivamenteJornada, consultarConfirmacionFeriado,
  guardarConfirmacionFeriado, guardarDiaCalendario, previsualizarImportacionFeriados,
} from "./acciones";
import { fechaISOdeTexto, textoDeFechaISO } from "./fechas";

export const metadata = { title: "Feriados y días no laborables" };

const anioActual = () =>
  Number(new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()).slice(0, 4));

/**
 * TK-68 · UC-75 (RN-LIQ-47) y UC-76 (RN-LIQ-48), ampliado en TK-103
 * (UC-75/76 extendidos, UC-102): pantalla propia de los feriados y días no
 * laborables de la empresa —también en Liquidación—, con la confirmación de
 * trabajo por legajo y masiva y la importación anual. El permiso
 * `feriados:administrar` se verifica acá y en cada acción, antes de leer.
 */
export default async function FeriadosPage({ searchParams }: PageProps<"/liquidacion/feriados">) {
  const { sesion, liquidacion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("feriados:administrar")) return <SinPermiso />;

  const parametros = await searchParams;
  const texto = (clave: string) => {
    const valor = parametros[clave];
    return typeof valor === "string" ? valor.trim() : "";
  };
  const anio = anioActual();
  const desde = fechaISOdeTexto(texto("desde")) || `${anio}-01-01`;
  const hasta = fechaISOdeTexto(texto("hasta")) || `${anio}-12-31`;
  const rangoInvalido = hasta < desde;

  const dias = rangoInvalido ? [] : await liquidacion.consultarCalendario(actor, desde, hasta);
  const empleados = await personal.listarEmpleados(actor);

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <Link href="/liquidacion/horas" className="text-sm text-purple underline">
        Volver a Horas trabajadas
      </Link>
      <header className="space-y-1">
        <h1 className="text-[28px] font-semibold">Feriados y días no laborables</h1>
        <p className="text-sm text-text-2">
          Días especiales de la empresa —como máximo uno por fecha— y confirmación de las horas efectivas
          trabajadas en cada día especial, feriado nacional o día no laborable. Al generar la planilla,
          el pago se calcula según los porcentajes configurados para cada caso
          {actor.permisos.has("conceptos:administrar") && (
            <>
              {" ("}
              <Link href="/liquidacion/conceptos#porcentajes-dias-especiales"
                className="text-purple underline">
                configurar los porcentajes de pago
              </Link>
              {")"}
            </>
          )}
          .
        </p>
      </header>

      <form method="get" aria-labelledby="titulo-rango-feriados"
        className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
        <h2 id="titulo-rango-feriados" className="sr-only">Rango de fechas del calendario</h2>
        <div className="space-y-1">
          <Label htmlFor="feriados-desde">Desde</Label>
          <Input id="feriados-desde" name="desde" type="text" required inputMode="numeric" autoComplete="off"
            placeholder="DD/MM/AAAA" pattern="\d{2}/\d{2}/\d{4}" aria-describedby="feriados-rango-ayuda"
            defaultValue={textoDeFechaISO(desde)} className="min-h-11 text-sm" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="feriados-hasta">Hasta</Label>
          <Input id="feriados-hasta" name="hasta" type="text" required inputMode="numeric" autoComplete="off"
            placeholder="DD/MM/AAAA" pattern="\d{2}/\d{2}/\d{4}" aria-describedby="feriados-rango-ayuda"
            defaultValue={textoDeFechaISO(hasta)} className="min-h-11 text-sm" />
        </div>
        <Button type="submit" className="min-h-11">Consultar</Button>
        <p id="feriados-rango-ayuda" className="basis-full text-sm text-text-2">
          Ingresá las fechas como DD/MM/AAAA.
        </p>
      </form>

      {rangoInvalido && (
        <Alerta>Revisá las fechas: «desde» no puede ser posterior a «hasta».</Alerta>
      )}

      <CalendarioFeriados
        dias={dias}
        empleados={empleados}
        accionDia={guardarDiaCalendario}
        accionConfirmacion={guardarConfirmacionFeriado}
        consultarConfirmacion={consultarConfirmacionFeriado}
      />

      <ConfirmacionMasivaFeriados
        dias={dias}
        empleados={empleados}
        accionMasiva={confirmarMasivamenteJornada}
      />

      <ImportacionFeriados
        anioActual={anio}
        accionPrevisualizar={previsualizarImportacionFeriados}
        accionConfirmar={confirmarImportacionFeriados}
      />
    </section>
  );
}
