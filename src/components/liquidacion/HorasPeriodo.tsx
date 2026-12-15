"use client";

import { useActionState, useEffect, useState } from "react";
import { BuscadorEmpleado } from "@/components/personal/BuscadorEmpleado";
import {
  FormularioIncidenciaPresentismo,
  type AccionIncidenciaPresentismo,
} from "@/components/liquidacion/FormularioIncidenciaPresentismo";
import type { DetalleHorasEmpleado } from "@/application/liquidacion/HorasTrabajadas";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MonthPicker } from "@/components/ui/MonthPicker";
import { Label } from "@/components/ui/label";

/**
 * Pantalla de UC-29 v2 (M2.3): período y buscador, propuesta estimada con
 * detalle diario, confirmación o corrección con motivo (RN-LIQ-30), cero
 * confirmado distinto de pendiente (RN-LIQ-31) y período pagado congelado
 * (RN-LIQ-32).
 */

export interface EstadoHorasTrabajadas {
  readonly error?: string;
  readonly guardado?: boolean;
  readonly empleado?: number;
  readonly anio?: number;
  readonly mes?: number;
}

const etiquetaEstado: Record<string, string> = {
  PENDIENTE: "Pendiente de confirmar",
  CONFIRMADA: "Confirmada",
  CORREGIDA: "Corregida",
  SIN_HORARIO_MANUAL: "Sin horario: carga manual",
};

/** TK-68: rótulos de la clasificación nocturna (RN-LIQ-50). */
const etiquetaJornadaNocturna: Record<string, string> = {
  DIURNA: "Diurna",
  MIXTA: "Mixta",
  INTEGRAMENTE_NOCTURNA: "Íntegramente nocturna",
};

const formatoHora = (minutos: number) =>
  `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;

const formatoFechaCorta = (iso: string) => iso.split("-").reverse().join("/");

const hoy = () => {
  const actual = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  return { anio: Number(actual.slice(0, 4)), mes: Number(actual.slice(5, 7)) };
};

export function HorasPeriodo({
  accion,
  consultarDetalle,
  accionIncidencia,
}: {
  readonly accion: (estado: EstadoHorasTrabajadas, datos: FormData) => Promise<EstadoHorasTrabajadas>;
  readonly consultarDetalle: (empleado: number, anio: number, mes: number) => Promise<DetalleHorasEmpleado | null>;
  /** TK-67: carga de tardanzas/salidas anticipadas del empleado elegido. */
  readonly accionIncidencia?: AccionIncidenciaPresentismo;
}) {
  const periodoActual = hoy();
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [anio, setAnio] = useState(periodoActual.anio);
  const [mes, setMes] = useState(periodoActual.mes);
  const [peticion, setPeticion] = useState<{ empleado: number; anio: number; mes: number } | null>(null);
  const [empleado, setEmpleado] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<DetalleHorasEmpleado | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [falloDetalle, setFalloDetalle] = useState(false);

  // Los estados de carga y fallo se fijan en los manejadores (no dentro del
  // efecto): el efecto solo sincroniza el resultado asincrónico.
  const pedirDetalle = (empleado: number, anioP: number, mesP: number) => {
    setCargandoDetalle(true);
    setFalloDetalle(false);
    setDetalle(null);
    setPeticion({ empleado, anio: anioP, mes: mesP });
  };

  useEffect(() => {
    if (!peticion) return;
    let vivo = true;
    consultarDetalle(peticion.empleado, peticion.anio, peticion.mes)
      .then((datos) => { if (vivo) setDetalle(datos); })
      .catch(() => { if (vivo) setFalloDetalle(true); })
      .finally(() => { if (vivo) setCargandoDetalle(false); });
    return () => { vivo = false; };
  }, [peticion, consultarDetalle]);

  useEffect(() => {
    if (!estado.guardado || !estado.empleado) return;
    consultarDetalle(estado.empleado, estado.anio ?? anio, estado.mes ?? mes)
      .then((datos) => setDetalle(datos))
      .catch(() => setFalloDetalle(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.guardado, estado.empleado]);

  const propuesta = detalle?.propuesta ?? null;
  const congelado = detalle?.pagadaCongelada ?? false;

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="space-y-1">
          <Label htmlFor="horas-periodo">Período</Label>
          <MonthPicker id="horas-periodo" name="periodo"
            value={`${anio}-${String(mes).padStart(2, "0")}`}
            onChange={(valor) => {
              const [nuevoAnio, nuevoMes] = valor.split("-").map(Number);
              if (nuevoAnio && nuevoMes) {
                setAnio(nuevoAnio); setMes(nuevoMes);
                if (empleado) pedirDetalle(empleado, nuevoAnio, nuevoMes);
              }
            }}
            className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm" />
        </div>
      </form>

      <form action={guardar} className="space-y-4 rounded-lg border bg-surface p-5">
        <div className="space-y-1">
          <Label htmlFor="horas-empleado">Empleado</Label>
          <BuscadorEmpleado id="horas-empleado" nombre="empleado" etiqueta="Empleado" proposito="horas"
            alElegir={(opcion) => {
              const nuevo = opcion ? Number(opcion.id) : null;
              setEmpleado(nuevo);
              if (nuevo) pedirDetalle(nuevo, anio, mes); else { setPeticion(null); setDetalle(null); }
            }} />
        </div>
        {cargandoDetalle && <p className="text-sm text-text-2">Calculando la propuesta…</p>}
        {falloDetalle && <Alerta>No se pudo calcular la propuesta. Reintentá.</Alerta>}

        {detalle && (
          <>
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-md border p-3">
                <p className="text-sm text-text-2">Propuestas (estimación)</p>
                <p className="text-lg font-semibold">{detalle.propuesta?.horasPropuestas ?? "—"} h</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-sm text-text-2">Pagables por jornada</p>
                <p className="text-lg font-semibold">{detalle.propuesta?.horasPagables ?? "—"} h</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-sm text-text-2">Adicionales</p>
                <p className="text-lg font-semibold">{detalle.propuesta?.horasAdicionales ?? "—"} h</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-sm text-text-2">Estado</p>
                <p className="text-lg font-semibold">{etiquetaEstado[detalle.estado] ?? detalle.estado}</p>
              </div>
            </div>
            <p className="text-sm text-text-2">
              Estimación basada en el horario y los datos registrados: sin fichadas, no acredita asistencia real.
            </p>
            {detalle.estado === "SIN_HORARIO_MANUAL" && (
              <p className="text-sm text-text-2">
                Legajo sin horario configurado: la carga es manual y queda marcada con origen manual (RN-LIQ-32).
              </p>
            )}
            {detalle.guardado && (
              <p className="text-sm text-text-2">
                Guardadas: {detalle.guardado.horas} h · origen {detalle.guardado.origen === "MANUAL" ? "manual" : "horario"}
                {detalle.guardado.motivo ? ` · ${detalle.guardado.motivo}` : ""}
              </p>
            )}
            {detalle.desfasado && (
              <Alerta>
                La propuesta cambió ({detalle.propuesta?.horasPropuestas} h) desde la carga guardada
                ({detalle.guardado?.horas} h). Confirmá o corregí de nuevo si corresponde.
              </Alerta>
            )}
            {detalle.propuesta?.recargoHoras.length ? (
              <ul className="space-y-1 text-sm">
                {detalle.propuesta.recargoHoras.map((recargo) => (
                  <li key={recargo.tipo}>
                    Recargo {recargo.tipo.toLowerCase()}: {recargo.horas} h
                    {recargo.importeCentavos !== null
                      ? ` · importe propuesto: $ ${(recargo.importeCentavos / 100).toFixed(2)}`
                      : " · importe según fórmula de M4"}
                  </li>
                ))}
              </ul>
            ) : null}
            {detalle.horasExtra?.estado === "OK" && (
              <section aria-label="Horas extra" className="space-y-1 text-sm">
                <p className="font-medium">
                  Horas extra ({detalle.horasExtra.criterio === "DIARIO" ? "sobre el límite diario" : "sobre el límite mensual"} de{" "}
                  {detalle.horasExtra.umbralMinutos} min): {detalle.horasExtra.horasExtra} h
                  {detalle.horasExtra.valorHoraBaseCentavos !== null
                    ? ` · valor hora base $ ${(detalle.horasExtra.valorHoraBaseCentavos / 100).toFixed(2)}`
                    : ""}
                </p>
                <ul className="space-y-1">
                  {detalle.horasExtra.detallePorRecargo.map((extra) => (
                    <li key={extra.tipo}>
                      {extra.tipo.toLowerCase()}: {extra.horasExtra} h al {extra.milesimas / 1000} % · a liquidar: $
                      {(extra.importeBrutoCentavos / 100).toFixed(2)}
                    </li>
                  ))}
                </ul>
                <p className="text-text-2">
                  A liquidar en la remuneración bruta: $ {(detalle.horasExtra.importeBrutoCentavos / 100).toFixed(2)}
                  {detalle.modalidad === "HORARIA"
                    ? " (solo el recargo: la carga confirmada ya incluye esas horas al precio por hora)"
                    : ""}
                </p>
              </section>
            )}
            {detalle.horasExtra?.estado === "SIN_DETALLE" && (
              <Alerta>
                {detalle.horasExtra.motivo === "SIN_HORARIO"
                  ? "Faltan las jornadas del horario para clasificar las horas extra: cargá el horario del legajo o los adicionales con tramo."
                  : detalle.horasExtra.motivo === "SIN_PRECIO"
                    ? "Falta el precio vigente de la categoría para valorar las horas extra."
                    : detalle.horasExtra.motivo === "CARGA_INSUFICIENTE"
                      ? "Las horas confirmadas o corregidas quedan por debajo del trabajo efectivo del detalle: corregí la carga (con motivo) o el detalle antes de liquidar el recargo."
                      : "El detalle cargado no permite clasificar las horas extra: revisá los adicionales con tramo, los solapamientos y los recargos vigentes."}
              </Alerta>
            )}
            {detalle.jornadaNocturna?.efectiva && (
              <section aria-label="Jornada nocturna" className="space-y-1 text-sm">
                <p className="font-medium">
                  Jornada nocturna (estimación desde el horario y los datos registrados)
                </p>
                <p>
                  Sobre el trabajo efectivo del detalle: {detalle.jornadaNocturna.efectiva.horasNocturnas} h
                  nocturnas en {detalle.jornadaNocturna.efectiva.cantidadDiurnas} diurnas,{" "}
                  {detalle.jornadaNocturna.efectiva.cantidadMixtas} mixtas y{" "}
                  {detalle.jornadaNocturna.efectiva.cantidadIntegramenteNocturnas} íntegramente nocturnas.
                </p>
                {detalle.jornadaNocturna.efectiva.minutosMixtaEquivalentes > 0 && (
                  <p className="text-text-2">
                    Equivalencia de jornada mixta (informativa, art. 200):{" "}
                    {detalle.jornadaNocturna.efectiva.minutosMixtaEquivalentes} min. Este detalle no la descuenta
                    ni la paga: la política la define el convenio o RRHH.
                  </p>
                )}
                {detalle.jornadaNocturna.efectiva.cantidadQueExcedenLimiteIntegra > 0 && (
                  <p className="text-text-2">
                    Jornadas íntegramente nocturnas por encima del límite general de 7 h:{" "}
                    {detalle.jornadaNocturna.efectiva.cantidadQueExcedenLimiteIntegra} (informativo).
                  </p>
                )}
                {detalle.jornadaNocturna.efectiva.minutosAdicionalesSinTramo > 0 && (
                  <p className="text-text-2">
                    {detalle.jornadaNocturna.efectiva.minutosAdicionalesSinTramo} min adicionales sin tramo horario
                    no se pudieron clasificar.
                  </p>
                )}
                {detalle.jornadaNocturna.programada && (
                  <p className="text-text-2">
                    Desde el horario programado, sin descontar faltas ni vacaciones:{" "}
                    {detalle.jornadaNocturna.programada.horasNocturnas} h nocturnas en{" "}
                    {detalle.jornadaNocturna.programada.cantidadJornadas} jornadas.
                  </p>
                )}
                {detalle.jornadaNocturna.feriadosNacionales?.length > 0 && (
                  <p className="text-text-2">
                    {detalle.jornadaNocturna.feriadosNacionales.length === 1
                      ? "Feriado nacional"
                      : "Feriados nacionales"}: {detalle.jornadaNocturna.feriadosNacionales.map((feriado) =>
                      `${formatoFechaCorta(feriado.fecha)} (${feriado.nombre}): ` +
                      (feriado.confirmacion === "CONFIRMADA_CON_TRABAJO"
                        ? "se usan los tramos confirmados por Administración o RRHH"
                        : feriado.confirmacion === "CONFIRMADA_SIN_TRABAJO"
                          ? "confirmado sin trabajo, no computa como jornada efectiva"
                          : feriado.confirmacion === "SIN_CONFIRMAR"
                            ? "pendiente de confirmación, no se simula trabajo por horario"
                            : "sin acceso a las confirmaciones, no se simula trabajo por horario"),
                    ).join(" · ")}
                  </p>
                )}
                {detalle.jornadaNocturna.franjasAplicadas.length > 0 && (
                  <p className="text-text-2">
                    Franja aplicada: {detalle.jornadaNocturna.franjasAplicadas.map((franja) =>
                      `${formatoHora(franja.desdeMinutos)}–${formatoHora(franja.hastaMinutos)} ` +
                      `(${franja.origen === "LEGAL" ? "legal" : "categoría"}, ` +
                      `${formatoFechaCorta(franja.primeraFecha)} a ${formatoFechaCorta(franja.ultimaFecha)})`,
                    ).join(" · ")}. Sin fichadas, no acredita asistencia real ni importes.
                  </p>
                )}
              </section>
            )}
            {detalle.jornadaNocturna?.estado === "SIN_HORARIO" && (
              <Alerta>
                Sin horario configurado no se puede clasificar la jornada nocturna: cargá el horario del legajo o
                adicionales con tramo.
              </Alerta>
            )}
            {detalle.jornadaNocturna?.estado === "SIN_DETALLE" && !detalle.jornadaNocturna.efectiva && (
              <Alerta>
                El detalle horario no permite clasificar la jornada nocturna: revisá los tramos cargados y los
                solapamientos.
              </Alerta>
            )}
            {detalle.fechas.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Detalle diario de la propuesta</caption>
                  <thead>
                    <tr className="border-b text-left">
                      <th scope="col" className="py-2">Fecha</th>
                      <th scope="col" className="py-2">Programadas</th>
                      <th scope="col" className="py-2">Pagables</th>
                      <th scope="col" className="py-2">Adicionales</th>
                      <th scope="col" className="py-2">Horas extra</th>
                      <th scope="col" className="py-2">Jornada nocturna</th>
                      <th scope="col" className="py-2">Nocturnas efectivas</th>
                      <th scope="col" className="py-2">Notas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detalle.fechas.filter((dia) => dia.programados > 0 || dia.adicionales > 0).map((dia) => (
                      <tr key={dia.fecha} className="border-b">
                        <td className="py-2">{dia.fecha.split("-").reverse().join("/")}</td>
                        <td className="py-2">{dia.programados / 60} h</td>
                        <td className="py-2">{dia.pagables / 60} h</td>
                        <td className="py-2">{dia.adicionales / 60} h</td>
                        <td className="py-2">{dia.minutosExtra > 0 ? `${dia.minutosExtra / 60} h` : "—"}</td>
                        <td className="py-2">
                          {dia.tipoJornadaNocturnaEfectiva
                            ? (etiquetaJornadaNocturna[dia.tipoJornadaNocturnaEfectiva] ?? dia.tipoJornadaNocturnaEfectiva)
                            : "—"}
                        </td>
                        <td className="py-2">
                          {dia.minutosNocturnosEfectivos > 0 ? `${dia.minutosNocturnosEfectivos / 60} h` : "—"}
                        </td>
                        <td className="py-2">
                          {(dia.motivoNoPagable ?? [dia.enVacaciones ? "Vacaciones" : null, dia.esFeriado ? "Feriado" : null]
                            .filter(Boolean).join(" · ")) || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {detalle && !congelado && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="horas-cargadas">Horas a confirmar o corregir (0 = cero confirmado)</Label>
              <Input id="horas-cargadas" name="horas" inputMode="decimal" required
                defaultValue={detalle.guardado?.horas ?? ""} className="min-h-12 text-base" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="horas-motivo">Motivo (obligatorio)</Label>
              <Input id="horas-motivo" name="motivo" required className="min-h-12 text-base" />
            </div>
          </div>
        )}
        {detalle && !congelado && (
          <Button type="submit" disabled={pendiente || !empleado} className="min-h-12">
            {pendiente ? "Guardando…" : "Guardar horas"}
          </Button>
        )}
        {congelado && (
          <p className="text-sm text-text-2">La planilla del período está pagada: las horas y su desglose quedan congelados.</p>
        )}
        {estado.error && <Alerta>{estado.error}</Alerta>}
        <p role="status" className="text-sm text-green">
          {estado.guardado ? "Horas guardadas con motivo y auditoría; la propuesta sigue siendo una estimación." : ""}
        </p>
        <input type="hidden" name="anio" value={anio} />
        <input type="hidden" name="mes" value={mes} />
      </form>
      {empleado !== null && accionIncidencia && !congelado && (
        <FormularioIncidenciaPresentismo empleadoId={empleado} accion={accionIncidencia} />
      )}
    </section>
  );
}
