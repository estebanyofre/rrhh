"use client";

import { useActionState, useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Editor del horario del legajo (UC-41, M2.1). La definición viaja como JSON
 * en un campo oculto y el servidor la valida con zod y el dominio. Los
 * minutos se editan como HH:MM; los tramos son intervalos de trabajo y el
 * tiempo entre tramos es pausa (RN-HOR-02).
 */

export type DefinicionHorario = {
  readonly semanasCiclo: number;
  readonly reglasSemanales: readonly { readonly diaSemana: number; readonly semanaCiclo: number; readonly tramos: readonly Tramo[] }[];
  readonly reglasMensuales: readonly { readonly diaSemana: number; readonly ocurrencia: number; readonly tramos: readonly Tramo[] }[];
  readonly excepciones: readonly { readonly fecha: string; readonly sinJornada: boolean; readonly tramos: readonly Tramo[] }[];
};

type Tramo = { readonly desde: number; readonly hasta: number };

type JornadaVista = {
  readonly fecha: string;
  readonly fuente: string | null;
  readonly tramos: readonly Tramo[];
  readonly minutos: number;
};

export interface EstadoHorario {
  readonly datos?: unknown;
  readonly error?: string;
  readonly guardado?: boolean;
}

export interface PrevisualizacionHorario {
  readonly jornadas?: readonly JornadaVista[];
  readonly error?: string;
}

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const TRAMO_POR_DEFECTO: Tramo = { desde: 540, hasta: 1020 };
/** Mismo máximo que el dominio y la base: `semanas_ciclo` admite 1 a 26. */
const SEMANAS_CICLO_MAXIMO = 26;
const SEMANAS_CICLO = Array.from({ length: SEMANAS_CICLO_MAXIMO }, (_, i) => i + 1);

const hhmm = (minuto: number): string =>
  `${String(Math.floor(minuto / 60)).padStart(2, "0")}:${String(minuto % 60).padStart(2, "0")}`;

const aMinutos = (valor: string): number => {
  const [horas = Number.NaN, minutos = Number.NaN] = valor.split(":").map(Number);
  return Number.isFinite(horas) && Number.isFinite(minutos) ? horas * 60 + minutos : Number.NaN;
};

const fechaTexto = (iso: string): string => iso.split("-").reverse().join("/");

export function FormularioHorario({
  accion,
  previsualizar,
  inicial,
  vigenteDesdeInicial,
  motivoInicial,
}: {
  readonly accion: (estado: EstadoHorario, datos: FormData) => Promise<EstadoHorario>;
  readonly previsualizar: (definicion: string, vigenteDesde: string, desde: string, hasta: string) => Promise<PrevisualizacionHorario>;
  readonly inicial: DefinicionHorario;
  readonly vigenteDesdeInicial: string;
  readonly motivoInicial: string;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [semanasCiclo, setSemanasCiclo] = useState(inicial.semanasCiclo);
  const [semanales, setSemanales] = useState(inicial.reglasSemanales);
  const [mensuales, setMensuales] = useState(inicial.reglasMensuales);
  const [excepciones, setExcepciones] = useState(inicial.excepciones);
  const [prevista, setPrevista] = useState<PrevisualizacionHorario | null>(null);
  const [previendo, previendoDesde] = useTransition();
  const definicion = { semanasCiclo, reglasSemanales: semanales, reglasMensuales: mensuales, excepciones };

  const cambiarCiclo = (ciclo: number) => {
    setSemanasCiclo(ciclo);
    setSemanales(semanales.filter((regla) => regla.semanaCiclo <= ciclo));
  };

  const tramosDeDia = (diaSemana: number, semanaCiclo: number): readonly Tramo[] =>
    semanales.find((regla) => regla.diaSemana === diaSemana && regla.semanaCiclo === semanaCiclo)?.tramos ?? [];

  const fijarTramosDeDia = (diaSemana: number, semanaCiclo: number, tramos: readonly Tramo[]) => {
    setSemanales((reglas) => [
      ...reglas.filter((regla) => !(regla.diaSemana === diaSemana && regla.semanaCiclo === semanaCiclo)),
      ...(tramos.length ? [{ diaSemana, semanaCiclo, tramos }] : []),
    ]);
  };

  const previsualizarAhora = () => {
    const valor = (campo: string) => (document.getElementById(campo) as HTMLInputElement | null)?.value ?? "";
    previendoDesde(async () => {
      setPrevista(await previsualizar(
        JSON.stringify(definicion), valor("horario-vigente-desde"), valor("horario-previa-desde"), valor("horario-previa-hasta"),
      ));
    });
  };

  const totalPrevia = prevista?.jornadas?.reduce((total, jornada) => total + jornada.minutos, 0);

  return (
    <form action={guardar} className="space-y-6">
      <input type="hidden" name="definicion" value={JSON.stringify(definicion)} />
      <fieldset disabled={pendiente} className="space-y-6">
        <section className="space-y-3 rounded-lg border bg-surface p-5" aria-labelledby="horario-vigencia">
          <h2 id="horario-vigencia" className="text-xl font-semibold">Vigencia y ciclo</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="horario-vigente-desde">Vigente desde (DD/MM/AAAA)</Label>
              <Input id="horario-vigente-desde" name="vigenteDesde" type="text" inputMode="numeric" required
                defaultValue={vigenteDesdeInicial} className="min-h-12 text-base" />
              <p className="text-sm text-text-2">Cierra el horario anterior el día previo.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="horario-ciclo">Semanas del ciclo</Label>
              <select id="horario-ciclo" value={semanasCiclo} className="min-h-12 rounded-md border bg-transparent px-2 text-base"
                onChange={(evento) => cambiarCiclo(Number(evento.target.value))}>
                {SEMANAS_CICLO.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <p className="text-sm text-text-2">1 = semanal fijo; hasta 26. El ciclo se cuenta desde la fecha de inicio.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="horario-motivo">Motivo (opcional)</Label>
              <Input id="horario-motivo" name="motivo" defaultValue={motivoInicial} className="min-h-12 text-base" />
            </div>
          </div>
        </section>

        <section className="space-y-3 rounded-lg border bg-surface p-5" aria-labelledby="horario-semanal">
          <h2 id="horario-semanal" className="text-xl font-semibold">Jornada por día del ciclo</h2>
          <p className="text-sm text-text-2">Un día sin tramos no tiene jornada. El intervalo entre tramos es pausa y no cuenta. Un tramo que termina antes de empezar cruza medianoche y reparte los minutos entre las dos fechas.</p>
          <div className="space-y-4">
            {Array.from({ length: semanasCiclo }, (_, semanaIndice) => (
              <div key={semanaIndice}>
                <h3 className="font-semibold">Semana {semanaIndice + 1} del ciclo</h3>
                <div className="mt-2 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {DIAS.map((dia, diaIndice) => {
                    const tramos = tramosDeDia(diaIndice + 1, semanaIndice + 1);
                    return (
                      <div key={dia} className="space-y-2 rounded-md border p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{dia}</span>
                          {tramos.length === 0 && <span className="text-sm text-text-2">Sin jornada</span>}
                        </div>
                        {tramos.map((tramo, tramoIndice) => (
                          <div key={tramoIndice} className="flex min-w-0 items-center gap-1">
                            <input type="time" step={60} aria-label={`${dia} semana ${semanaIndice + 1} desde`}
                              value={hhmm(tramo.desde)} className="min-h-9 min-w-0 flex-1 rounded-md border bg-transparent px-2 text-sm"
                              onChange={(evento) => {
                                const desde = aMinutos(evento.target.value);
                                if (!Number.isFinite(desde)) return;
                                fijarTramosDeDia(diaIndice + 1, semanaIndice + 1,
                                  tramos.map((actual, indice) => indice === tramoIndice ? { ...actual, desde } : actual));
                              }} />
                            <span aria-hidden>–</span>
                            <input type="time" step={60} aria-label={`${dia} semana ${semanaIndice + 1} hasta`}
                              value={hhmm(tramo.hasta)} className="min-h-9 min-w-0 flex-1 rounded-md border bg-transparent px-2 text-sm"
                              onChange={(evento) => {
                                const hasta = aMinutos(evento.target.value);
                                if (!Number.isFinite(hasta)) return;
                                fijarTramosDeDia(diaIndice + 1, semanaIndice + 1,
                                  tramos.map((actual, indice) => indice === tramoIndice ? { ...actual, hasta } : actual));
                              }} />
                            <button type="button" aria-label={`Quitar tramo de ${dia} semana ${semanaIndice + 1}`} title="Quitar tramo"
                              className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-purple hover:bg-surface-2"
                              onClick={() => fijarTramosDeDia(diaIndice + 1, semanaIndice + 1,
                                tramos.filter((_, indice) => indice !== tramoIndice))}>
                              <X size={18} aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                        <button type="button" aria-label={`Agregar tramo a ${dia} semana ${semanaIndice + 1}`} title="Agregar tramo"
                          className="inline-flex size-9 items-center justify-center rounded-md text-purple hover:bg-surface-2"
                          onClick={() => fijarTramosDeDia(diaIndice + 1, semanaIndice + 1, [...tramos, TRAMO_POR_DEFECTO])}>
                          <Plus size={18} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3 rounded-lg border bg-surface p-5" aria-labelledby="horario-mensual">
          <h2 id="horario-mensual" className="text-xl font-semibold">Reglas mensuales</h2>
          <p className="text-sm text-text-2">El n-ésimo día de semana del mes reemplaza la regla semanal de esa fecha. Si el mes no tiene esa ocurrencia, la regla no aplica.</p>
          {mensuales.map((regla, indice) => (
            <div key={indice} className="flex flex-wrap items-end gap-2 rounded-md border p-3">
              <div className="space-y-1">
                <Label htmlFor={`mensual-dia-${indice}`}>Día de la semana</Label>
                <select id={`mensual-dia-${indice}`} value={regla.diaSemana} className="min-h-12 rounded-md border bg-transparent px-2 text-base"
                  onChange={(evento) => setMensuales(mensuales.map((actual, i) => i === indice ? { ...actual, diaSemana: Number(evento.target.value) } : actual))}>
                  {DIAS.map((dia, diaIndice) => <option key={dia} value={diaIndice + 1}>{dia}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`mensual-ocurrencia-${indice}`}>Ocurrencia</Label>
                <select id={`mensual-ocurrencia-${indice}`} value={regla.ocurrencia} className="min-h-12 rounded-md border bg-transparent px-2 text-base"
                  onChange={(evento) => setMensuales(mensuales.map((actual, i) => i === indice ? { ...actual, ocurrencia: Number(evento.target.value) } : actual))}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{`${n}º`}</option>)}
                </select>
              </div>
              {regla.tramos.map((tramo, tramoIndice) => (
                <div key={tramoIndice} className="flex items-center gap-1">
                  <input type="time" step={60} aria-label={`Regla mensual ${indice + 1} desde`} value={hhmm(tramo.desde)}
                    className="min-h-12 rounded-md border bg-transparent px-2 text-base"
                    onChange={(evento) => {
                      const desde = aMinutos(evento.target.value);
                      if (!Number.isFinite(desde)) return;
                      setMensuales(mensuales.map((actual, i) => i === indice
                        ? { ...actual, tramos: actual.tramos.map((t, j) => j === tramoIndice ? { ...t, desde } : t) }
                        : actual));
                    }} />
                  <span aria-hidden>–</span>
                  <input type="time" step={60} aria-label={`Regla mensual ${indice + 1} hasta`} value={hhmm(tramo.hasta)}
                    className="min-h-12 rounded-md border bg-transparent px-2 text-base"
                    onChange={(evento) => {
                      const hasta = aMinutos(evento.target.value);
                      if (!Number.isFinite(hasta)) return;
                      setMensuales(mensuales.map((actual, i) => i === indice
                        ? { ...actual, tramos: actual.tramos.map((t, j) => j === tramoIndice ? { ...t, hasta } : t) }
                        : actual));
                    }} />
                </div>
              ))}
              <button type="button" className="min-h-11 px-2 text-sm text-purple underline"
                onClick={() => setMensuales(mensuales.filter((_, i) => i !== indice))}>
                Quitar regla
              </button>
            </div>
          ))}
          <button type="button" className="min-h-11 text-sm text-purple underline"
            onClick={() => setMensuales([...mensuales, { diaSemana: 6, ocurrencia: 2, tramos: [TRAMO_POR_DEFECTO] }])}>
            Agregar regla mensual
          </button>
        </section>

        <section className="space-y-3 rounded-lg border bg-surface p-5" aria-labelledby="horario-excepciones">
          <h2 id="horario-excepciones" className="text-xl font-semibold">Excepciones por fecha</h2>
          <p className="text-sm text-text-2">La excepción reemplaza la jornada de ese día: un feriado la quita; un cambio puntual fija otros tramos. Debe caer dentro de la vigencia.</p>
          {excepciones.map((excepcion, indice) => (
            <div key={indice} className="flex flex-wrap items-end gap-2 rounded-md border p-3">
              <div className="space-y-1">
                <Label htmlFor={`excepcion-fecha-${indice}`}>Fecha (DD/MM/AAAA)</Label>
                <Input id={`excepcion-fecha-${indice}`} type="text" inputMode="numeric" defaultValue={fechaTexto(excepcion.fecha)}
                  className="min-h-12 text-base"
                  onChange={(evento) => {
                    const partes = evento.target.value.trim().split("/");
                    if (partes.length === 3) {
                      const [dia, mes, anio] = partes;
                      if (/^\d{2}$/.test(dia ?? "") && /^\d{2}$/.test(mes ?? "") && /^\d{4}$/.test(anio ?? "")) {
                        const fecha = `${anio}-${mes}-${dia}`;
                        setExcepciones(excepciones.map((actual, i) => i === indice ? { ...actual, fecha } : actual));
                      }
                    }
                  }} />
              </div>
              <label className="flex min-h-12 items-center gap-2 text-sm">
                <input type="checkbox" checked={excepcion.sinJornada}
                  onChange={(evento) => setExcepciones(excepciones.map((actual, i) => i === indice
                    ? { ...actual, sinJornada: evento.target.checked, tramos: evento.target.checked ? [] : [TRAMO_POR_DEFECTO] }
                    : actual))} />
                Sin jornada (feriado)
              </label>
              {!excepcion.sinJornada && excepcion.tramos.map((tramo, tramoIndice) => (
                <div key={tramoIndice} className="flex items-center gap-1">
                  <input type="time" step={60} aria-label={`Excepción ${indice + 1} desde`} value={hhmm(tramo.desde)}
                    className="min-h-12 rounded-md border bg-transparent px-2 text-base"
                    onChange={(evento) => {
                      const desde = aMinutos(evento.target.value);
                      if (!Number.isFinite(desde)) return;
                      setExcepciones(excepciones.map((actual, i) => i === indice
                        ? { ...actual, tramos: actual.tramos.map((t, j) => j === tramoIndice ? { ...t, desde } : t) }
                        : actual));
                    }} />
                  <span aria-hidden>–</span>
                  <input type="time" step={60} aria-label={`Excepción ${indice + 1} hasta`} value={hhmm(tramo.hasta)}
                    className="min-h-12 rounded-md border bg-transparent px-2 text-base"
                    onChange={(evento) => {
                      const hasta = aMinutos(evento.target.value);
                      if (!Number.isFinite(hasta)) return;
                      setExcepciones(excepciones.map((actual, i) => i === indice
                        ? { ...actual, tramos: actual.tramos.map((t, j) => j === tramoIndice ? { ...t, hasta } : t) }
                        : actual));
                    }} />
                </div>
              ))}
              <button type="button" className="min-h-11 px-2 text-sm text-purple underline"
                onClick={() => setExcepciones(excepciones.filter((_, i) => i !== indice))}>
                Quitar excepción
              </button>
            </div>
          ))}
          <button type="button" className="min-h-11 text-sm text-purple underline"
            onClick={() => setExcepciones([...excepciones, { fecha: "", sinJornada: true, tramos: [] }])}>
            Agregar excepción
          </button>
        </section>

        <section className="space-y-3 rounded-lg border bg-surface p-5" aria-labelledby="horario-previa">
          <h2 id="horario-previa" className="text-xl font-semibold">Vista previa por fecha</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="horario-previa-desde">Desde (DD/MM/AAAA)</Label>
              <Input id="horario-previa-desde" type="text" inputMode="numeric" placeholder="DD/MM/AAAA" className="min-h-12 text-base" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="horario-previa-hasta">Hasta (DD/MM/AAAA)</Label>
              <Input id="horario-previa-hasta" type="text" inputMode="numeric" placeholder="DD/MM/AAAA" className="min-h-12 text-base" />
            </div>
            <Button type="button" variant="outline" className="min-h-12" disabled={previendo} onClick={previsualizarAhora}>
              {previendo ? "Calculando…" : "Ver vista previa"}
            </Button>
          </div>
          {prevista?.error && <Alerta>{prevista.error}</Alerta>}
          {prevista?.jornadas && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Jornadas programadas por fecha</caption>
                <thead>
                  <tr className="border-b text-left">
                    <th scope="col" className="py-2">Fecha</th>
                    <th scope="col" className="py-2">Jornada</th>
                    <th scope="col" className="py-2">Minutos</th>
                  </tr>
                </thead>
                <tbody>
                  {prevista.jornadas.map((jornada) => (
                    <tr key={jornada.fecha} className="border-b">
                      <td className="py-2">{fechaTexto(jornada.fecha)}</td>
                      <td className="py-2">
                        {jornada.tramos.length
                          ? jornada.tramos.map((tramo) => `${hhmm(tramo.desde)}–${hhmm(tramo.hasta)}`).join(", ")
                          : "Sin jornada"}
                      </td>
                      <td className="py-2">{jornada.minutos}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="py-2 font-semibold">Total</td>
                    <td />
                    <td className="py-2 font-semibold">{totalPrevia}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pendiente} className="min-h-12">{pendiente ? "Guardando…" : "Guardar"}</Button>
          <a href="../" className="inline-flex min-h-11 items-center text-sm text-purple underline">Cancelar</a>
        </div>
        {estado.error && <Alerta>{estado.error}</Alerta>}
        <p role="status" className="text-sm text-green">{estado.guardado ? "Horario guardado." : ""}</p>
      </fieldset>
    </form>
  );
}
