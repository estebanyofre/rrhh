"use client";

import { useActionState, useCallback, useEffect, useState } from "react";
import {
  minutosAtribuidosPorFecha,
  type ConfirmacionFeriadoVista,
  type DiaCalendarioVista,
} from "@/application/liquidacion/CalendarioFeriados";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/DatePicker";
import { fechaISOValida, textoAFechaISO } from "@/components/ui/fechas";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * TK-68 · UC-75 (RN-LIQ-47) y UC-76 (RN-LIQ-48), ampliado en TK-103: calendario
 * de la empresa (un día por fecha, feriado nacional o día no laborable, con la
 * marca «se paga aunque no se trabaje» solo en el no laborable) y confirmación
 * o corrección de los tramos efectivamente trabajados por un empleado en un
 * día especial, con pausas entre tramos. Confirmar sin tramos («no trabajó»)
 * es distinto de no tener ninguna confirmación. La confirmación registra
 * horas efectivas; el pago se calcula al generar la planilla según los
 * porcentajes configurados (UC-101).
 *
 * Desacoplado del servidor: recibe los días y los empleados ya cargados por
 * la pantalla (con permiso verificado) y las acciones como props.
 */

export interface EstadoCalendarioFeriados {
  readonly error?: string;
  readonly guardado?: "alta" | "correccion" | "eliminacion";
  readonly datos?: { fecha?: string; nombre?: string; tipo?: string; pagaSiNoTrabaja?: string };
}

export interface EstadoFormularioConfirmacionFeriado {
  readonly error?: string;
  readonly guardado?: boolean;
}

export interface EmpleadoParaConfirmacion {
  readonly id: string;
  readonly legajo: string;
  readonly apellido: string;
  readonly nombres: string;
}

const ETIQUETA_TIPO: Record<DiaCalendarioVista["tipo"], string> = {
  FERIADO_NACIONAL: "Feriado nacional",
  DIA_NO_LABORABLE: "Día no laborable",
};

const textoFecha = (iso: string) => iso.split("-").reverse().join("/");
const hhmm = (minutos: number): string =>
  `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;

const claseSelect =
  "min-h-12 w-full rounded-sm border border-border-control bg-surface px-3 text-base";

interface TramoEnEdicion {
  readonly desde: string;
  readonly hasta: string;
}

/**
 * TK-103 · UC-75: corrección de un día del calendario. La marca «se paga aunque
 * no se trabaje» solo está habilitada en un día no laborable; al volver a
 * feriado nacional se limpia.
 */
function FormularioCorreccionDia({ dia, accionDia, pendiente, alCancelar }: {
  readonly dia: DiaCalendarioVista;
  /** Despacho de `useActionState` del alta/corrección (firma de `form action`). */
  readonly accionDia: (formData: FormData) => void;
  readonly pendiente: boolean;
  readonly alCancelar: () => void;
}) {
  const [tipo, setTipo] = useState<DiaCalendarioVista["tipo"]>(dia.tipo);
  const [paga, setPaga] = useState(dia.pagaSiNoTrabaja);
  return (
    <form action={accionDia} aria-label={`Corregir ${dia.nombre}`} className="space-y-2">
      <input type="hidden" name="operacion" value="corregir" />
      <input type="hidden" name="id" value={dia.id} />
      <p className="text-text-2">
        La fecha {textoFecha(dia.fecha)} no se cambia: si está mal cargada, eliminala y
        volvé a cargarla.
      </p>
      <div className="space-y-1">
        <Label htmlFor={`correccion-nombre-${dia.id}`}>Nombre del día {dia.nombre}</Label>
        <Input id={`correccion-nombre-${dia.id}`} name="nombre" required
          defaultValue={dia.nombre} className="min-h-12 text-base" />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`correccion-tipo-${dia.id}`}>Tipo del día {dia.nombre}</Label>
        <select id={`correccion-tipo-${dia.id}`} name="tipo" required
          value={tipo}
          onChange={(evento) => {
            const nuevo = evento.target.value as DiaCalendarioVista["tipo"];
            setTipo(nuevo);
            if (nuevo !== "DIA_NO_LABORABLE") setPaga(false);
          }}
          className={claseSelect}>
          <option value="FERIADO_NACIONAL">Feriado nacional</option>
          <option value="DIA_NO_LABORABLE">Día no laborable</option>
        </select>
      </div>
      <label htmlFor={`correccion-paga-${dia.id}`} className="flex min-h-11 items-center gap-2 text-base">
        <input
          id={`correccion-paga-${dia.id}`}
          name="pagaSiNoTrabaja"
          type="checkbox"
          value="1"
          checked={paga}
          disabled={tipo !== "DIA_NO_LABORABLE"}
          onChange={(evento) => setPaga(evento.target.checked)}
          className="h-5 w-5"
        />
        Se paga aunque no se trabaje
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pendiente} className="min-h-11">
          {pendiente ? "Guardando…" : `Guardar corrección de ${dia.nombre}`}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={alCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

export function CalendarioFeriados({
  dias,
  empleados,
  accionDia,
  accionConfirmacion,
  consultarConfirmacion,
}: {
  readonly dias: readonly DiaCalendarioVista[];
  readonly empleados: readonly EmpleadoParaConfirmacion[];
  readonly accionDia: (
    estado: EstadoCalendarioFeriados,
    datos: FormData,
  ) => Promise<EstadoCalendarioFeriados>;
  readonly accionConfirmacion: (
    estado: EstadoFormularioConfirmacionFeriado,
    datos: FormData,
  ) => Promise<EstadoFormularioConfirmacionFeriado>;
  readonly consultarConfirmacion: (
    empleadoId: number,
    calendarioId: number,
  ) => Promise<ConfirmacionFeriadoVista | null>;
}) {
  const [estadoDia, guardarDia, pendienteDia] = useActionState(accionDia, {});
  const [estadoConfirmacion, guardarConfirmacion, pendienteConfirmacion] =
    useActionState(accionConfirmacion, {});
  const [corregirId, setCorregirId] = useState<number | null>(null);
  const [eliminarId, setEliminarId] = useState<number | null>(null);
  const [empleadoId, setEmpleadoId] = useState("");
  const [calendarioId, setCalendarioId] = useState("");
  const [sinTrabajo, setSinTrabajo] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [tramos, setTramos] = useState<readonly TramoEnEdicion[]>([{ desde: "", hasta: "" }]);
  const [peticion, setPeticion] = useState<{ empleadoId: number; calendarioId: number } | null>(null);
  const [confirmacionVista, setConfirmacionVista] = useState<ConfirmacionFeriadoVista | null>(null);
  const [consultada, setConsultada] = useState(false);

  // TK-103 · UC-76: la confirmación de tramos rige también en un día no laborable.
  const diasEspeciales = dias;
  const [tipoAlta, setTipoAlta] = useState(estadoDia.datos?.tipo ?? "FERIADO_NACIONAL");
  const [pagaAlta, setPagaAlta] = useState(estadoDia.datos?.pagaSiNoTrabaja === "1");
  const elegirTipoAlta = (tipo: string) => {
    setTipoAlta(tipo);
    if (tipo !== "DIA_NO_LABORABLE") setPagaAlta(false);
  };

  const pedirConfirmacion = (empleado: string, calendario: string) => {
    if (!empleado || !calendario) {
      setPeticion(null);
      setConfirmacionVista(null);
      setConsultada(false);
      return;
    }
    setPeticion({ empleadoId: Number(empleado), calendarioId: Number(calendario) });
  };

  const aplicarVista = useCallback((vista: ConfirmacionFeriadoVista | null) => {
    setConfirmacionVista(vista);
    setConsultada(true);
    setSinTrabajo(vista !== null && vista.tramos.length === 0);
    setMotivo(vista?.motivo ?? "");
    setTramos(
      vista && vista.tramos.length > 0
        ? vista.tramos.map((tramo) => ({ desde: hhmm(tramo.desde), hasta: hhmm(tramo.hasta) }))
        : [{ desde: "", hasta: "" }],
    );
  }, []);

  useEffect(() => {
    if (!peticion) return;
    let vivo = true;
    consultarConfirmacion(peticion.empleadoId, peticion.calendarioId)
      .then((vista) => {
        if (vivo) aplicarVista(vista);
      })
      .catch(() => {
        if (!vivo) return;
        setConfirmacionVista(null);
        setConsultada(false);
      });
    return () => {
      vivo = false;
    };
  }, [peticion, consultarConfirmacion, aplicarVista]);

  // Al guardar, la vista local quedó vieja: se vuelve a consultar la misma
  // pareja empleado–feriado (objeto de estado completo, como en Horas).
  useEffect(() => {
    if (!estadoConfirmacion.guardado || !empleadoId || !calendarioId) return;
    let vivo = true;
    consultarConfirmacion(Number(empleadoId), Number(calendarioId))
      .then((vista) => {
        if (vivo) aplicarVista(vista);
      })
      .catch(() => {
        if (vivo) {
          setConfirmacionVista(null);
          setConsultada(false);
        }
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoConfirmacion]);

  const cambiarTramo = (indice: number, campo: "desde" | "hasta", valor: string) => {
    setTramos((actuales) =>
      actuales.map((tramo, i) => (i === indice ? { ...tramo, [campo]: valor } : tramo)),
    );
  };

  // Si el estado conserva la fecha en ISO o como texto DD/MM/AAAA, se
  // normaliza a ISO para precargar el selector.
  const fechaAltaInicial = (() => {
    const valor = estadoDia.datos?.fecha;
    if (!valor) return undefined;
    return fechaISOValida(valor) ? valor : textoAFechaISO(valor) || undefined;
  })();

  // De los minutos efectivos totales, lo que sigue después de medianoche
  // pertenece a la fecha calendario siguiente: se muestra separado para no
  // atribuir todo el tramo al feriado. La atribución por fecha vive en
  // application (`minutosAtribuidosPorFecha`, vía segmentos del dominio),
  // la misma que usa el borrador de la planilla; acá el resto tras medianoche
  // se informa como parte del total anclado que cae el día siguiente.
  const minutosEnElFeriado = confirmacionVista
    ? minutosAtribuidosPorFecha([confirmacionVista])
        .find((atribuido) => atribuido.fecha === confirmacionVista.fecha)?.minutos ?? 0
    : 0;
  const minutosDiaSiguiente = confirmacionVista
    ? confirmacionVista.minutosEfectivos - minutosEnElFeriado
    : 0;

  const mensajeDia =
    estadoDia.guardado === "alta"
      ? "Día guardado en el calendario."
      : estadoDia.guardado === "correccion"
        ? "Corrección guardada: la fecha del día no cambió."
        : estadoDia.guardado === "eliminacion"
          ? "Día eliminado del calendario."
          : "";

  return (
    <div className="space-y-6">
      <section aria-labelledby="titulo-calendario-feriados" className="space-y-4">
        <h2 id="titulo-calendario-feriados" className="text-xl font-semibold">
          Días del calendario de la empresa
        </h2>
        {dias.length === 0 ? (
          <p className="text-sm">
            Todavía no hay días cargados en el rango consultado. Agregá el primero acá abajo.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Días del calendario de feriados</caption>
              <thead>
                <tr className="border-b text-left">
                  <th scope="col" className="py-2">Fecha</th>
                  <th scope="col" className="py-2">Nombre</th>
                  <th scope="col" className="py-2">Tipo</th>
                  <th scope="col" className="py-2">Pago</th>
                  <th scope="col" className="py-2">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {dias.map((dia) => (
                  <tr key={dia.id} className="border-b align-top">
                    <td className="py-2">
                      <time dateTime={dia.fecha}>{textoFecha(dia.fecha)}</time>
                    </td>
                    <td className="py-2">{dia.nombre}</td>
                    <td className="py-2">{ETIQUETA_TIPO[dia.tipo]}</td>
                    <td className="py-2">
                      {dia.pagaSiNoTrabaja ? "Se paga si no trabaja" : "—"}
                    </td>
                    <td className="py-2">
                      {corregirId === dia.id ? (
                        <FormularioCorreccionDia
                          dia={dia}
                          accionDia={guardarDia}
                          pendiente={pendienteDia}
                          alCancelar={() => setCorregirId(null)}
                        />
                      ) : eliminarId === dia.id ? (
                        <form action={guardarDia} aria-label={`Eliminar ${dia.nombre}`} className="space-y-2">
                          <input type="hidden" name="operacion" value="eliminar" />
                          <input type="hidden" name="id" value={dia.id} />
                          <p className="text-text-2">
                            Al eliminar un día con confirmaciones guardadas, la eliminación queda bloqueada
                            y el servidor lo informa.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <Button type="submit" variant="destructive" disabled={pendienteDia} className="min-h-11">
                              {pendienteDia ? "Eliminando…" : `Confirmar eliminación de ${dia.nombre}`}
                            </Button>
                            <Button type="button" variant="outline" className="min-h-11"
                              onClick={() => setEliminarId(null)}>
                              Cancelar
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <span className="flex flex-wrap gap-2">
                          <Button type="button" variant="outline" size="sm" className="min-h-9"
                            onClick={() => { setCorregirId(dia.id); setEliminarId(null); }}>
                            Corregir {dia.nombre}
                          </Button>
                          <Button type="button" variant="outline" size="sm" className="min-h-9"
                            onClick={() => { setEliminarId(dia.id); setCorregirId(null); }}>
                            Eliminar {dia.nombre}
                          </Button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {estadoDia.error && <Alerta>{estadoDia.error}</Alerta>}
        <p role="status" className="text-sm text-green">{mensajeDia}</p>
      </section>

      <form action={guardarDia} aria-labelledby="titulo-alta-dia"
        className="space-y-4 rounded-lg border border-border bg-surface p-5">
        <h2 id="titulo-alta-dia" className="text-xl font-semibold">Agregar un día al calendario</h2>
        <fieldset disabled={pendienteDia} className="space-y-4">
          <input type="hidden" name="operacion" value="alta" />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="feriados-fecha">Fecha del día</Label>
              <DatePicker id="feriados-fecha" name="fecha" required
                aria-describedby="feriados-fecha-ayuda"
                defaultValue={fechaAltaInicial} className="min-h-12 text-base" />
              <p id="feriados-fecha-ayuda" className="text-sm text-text-2">
                Ingresá la fecha como DD/MM/AAAA o elegila del calendario. Una misma fecha solo puede cargarse una vez.
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="feriados-nombre">Nombre del día</Label>
              <Input id="feriados-nombre" name="nombre" required
                defaultValue={estadoDia.datos?.nombre} className="min-h-12 text-base" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="feriados-tipo">Tipo de día</Label>
              <select id="feriados-tipo" name="tipo" required
                value={tipoAlta} onChange={(evento) => elegirTipoAlta(evento.target.value)}
                className={claseSelect}>
                <option value="FERIADO_NACIONAL">Feriado nacional</option>
                <option value="DIA_NO_LABORABLE">Día no laborable</option>
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="feriados-paga" className="flex min-h-11 items-center gap-2 text-base">
              <input
                id="feriados-paga"
                name="pagaSiNoTrabaja"
                type="checkbox"
                value="1"
                checked={pagaAlta}
                disabled={tipoAlta !== "DIA_NO_LABORABLE"}
                onChange={(evento) => setPagaAlta(evento.target.checked)}
                aria-describedby="feriados-paga-ayuda"
                className="h-5 w-5"
              />
              Se paga aunque no se trabaje
            </label>
            <p id="feriados-paga-ayuda" className="text-sm text-text-2">
              Solo en un día no laborable: si el empleado no lo trabaja, la modalidad horaria cobra las
              horas programadas de ese día.
            </p>
          </div>
          <Button type="submit" disabled={pendienteDia} className="min-h-12">
            {pendienteDia ? "Guardando…" : "Agregar al calendario"}
          </Button>
        </fieldset>
      </form>

      <form action={guardarConfirmacion} aria-labelledby="titulo-confirmacion-feriado"
        className="space-y-4 rounded-lg border border-border bg-surface p-5">
        <h2 id="titulo-confirmacion-feriado" className="text-xl font-semibold">
          Confirmar trabajo en un día especial
        </h2>
        <p className="text-sm text-text-2">
          Esta confirmación registra las horas efectivas trabajadas en el día especial. Al generar la
          planilla, el pago se calcula según los porcentajes configurados para cada caso. El horario
          previsto no acredita trabajo: solo cuentan los tramos que confirmes acá.
        </p>
        <fieldset disabled={pendienteConfirmacion} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="confirmacion-empleado">Empleado</Label>
              <select id="confirmacion-empleado" name="empleado" required value={empleadoId}
                onChange={(evento) => {
                  setEmpleadoId(evento.target.value);
                  pedirConfirmacion(evento.target.value, calendarioId);
                }}
                className={claseSelect}>
                <option value="">Seleccioná una opción</option>
                {empleados.map((empleado) => (
                  <option key={empleado.id} value={empleado.id}>
                    {`${empleado.apellido}, ${empleado.nombres} · Legajo ${empleado.legajo}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="confirmacion-feriado">Día especial</Label>
              <select id="confirmacion-feriado" name="calendarioId" required value={calendarioId}
                onChange={(evento) => {
                  setCalendarioId(evento.target.value);
                  pedirConfirmacion(empleadoId, evento.target.value);
                }}
                className={claseSelect}>
                <option value="">
                  {diasEspeciales.length === 0
                    ? "No hay días especiales cargados"
                    : "Seleccioná una opción"}
                </option>
                {diasEspeciales.map((dia) => (
                  <option key={dia.id} value={dia.id}>
                    {`${textoFecha(dia.fecha)} · ${dia.nombre}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {empleadoId && calendarioId && (
            confirmacionVista ? (
              <p role="status" className="rounded-lg border border-border bg-surface-2 p-3 text-sm">
                {confirmacionVista.estado === "CONFIRMADA_CON_TRABAJO"
                  ? minutosDiaSiguiente > 0
                    ? `Confirmada con trabajo: ${confirmacionVista.minutosEfectivos} minutos efectivos en total (incluye ${minutosDiaSiguiente} minutos del día siguiente); ${minutosEnElFeriado} minutos hasta medianoche corresponden a este día. `
                    : `Confirmada con trabajo: ${confirmacionVista.minutosEfectivos} minutos efectivos. `
                  : "Confirmada sin trabajo: se confirmó que no trabajó. "}
                Motivo guardado: {confirmacionVista.motivo}
              </p>
            ) : consultada ? (
              <p role="status" className="text-sm text-text-2">
                Sin confirmar: todavía no hay ninguna confirmación guardada para este empleado en este
                día especial.
              </p>
            ) : (
              <p role="status" className="text-sm text-text-2">Buscando la confirmación guardada…</p>
            )
          )}

          <div className="space-y-1">
            <label htmlFor="confirmacion-sin-trabajo" className="flex min-h-11 items-center gap-2 text-base">
              <input
                id="confirmacion-sin-trabajo"
                name="sinTrabajo"
                type="checkbox"
                value="1"
                checked={sinTrabajo}
                onChange={(evento) => setSinTrabajo(evento.target.checked)}
                className="h-5 w-5"
              />
              Confirmo que no trabajó este día
            </label>
            <p id="confirmacion-tramos-ayuda" className="text-sm text-text-2">
              Si un tramo termina antes de empezar, cruza medianoche: el total incluye los minutos del día
              siguiente, pero solo los de hasta medianoche corresponden a este día. El intervalo entre
              tramos es una pausa y no cuenta.
            </p>
          </div>

          <div className="space-y-3">
            {tramos.map((tramo, indice) => (
              <div key={indice} className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label htmlFor={`confirmacion-desde-${indice}`}>Tramo {indice + 1} desde (HH:MM)</Label>
                  <Input id={`confirmacion-desde-${indice}`} name="tramoDesde" type="time" step={60} required
                    disabled={sinTrabajo} value={tramo.desde}
                    onChange={(evento) => cambiarTramo(indice, "desde", evento.target.value)}
                    aria-describedby="confirmacion-tramos-ayuda" className="min-h-12 text-base" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`confirmacion-hasta-${indice}`}>Tramo {indice + 1} hasta (HH:MM)</Label>
                  <Input id={`confirmacion-hasta-${indice}`} name="tramoHasta" type="time" step={60} required
                    disabled={sinTrabajo} value={tramo.hasta}
                    onChange={(evento) => cambiarTramo(indice, "hasta", evento.target.value)}
                    aria-describedby="confirmacion-tramos-ayuda" className="min-h-12 text-base" />
                </div>
                <Button type="button" variant="outline" className="min-h-12" disabled={sinTrabajo || tramos.length === 1}
                  aria-label={`Quitar tramo ${indice + 1}`}
                  onClick={() => setTramos((actuales) => actuales.filter((_, i) => i !== indice))}>
                  Quitar tramo {indice + 1}
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" className="min-h-11" disabled={sinTrabajo}
              onClick={() => setTramos((actuales) => [...actuales, { desde: "", hasta: "" }])}>
              Agregar tramo
            </Button>
          </div>

          <div className="space-y-1">
            <Label htmlFor="confirmacion-motivo">Motivo de la confirmación</Label>
            <Input id="confirmacion-motivo" name="motivo" required value={motivo}
              onChange={(evento) => setMotivo(evento.target.value)} className="min-h-12 text-base" />
          </div>

          <Button type="submit" disabled={pendienteConfirmacion || !empleadoId || !calendarioId} className="min-h-12">
            {pendienteConfirmacion ? "Guardando…" : "Guardar confirmación"}
          </Button>
        </fieldset>
        {estadoConfirmacion.error && <Alerta>{estadoConfirmacion.error}</Alerta>}
        <p role="status" className="text-sm text-green">
          {estadoConfirmacion.guardado
            ? "Confirmación guardada con motivo y auditoría; al generar la planilla se calcula el pago según los porcentajes configurados."
            : ""}
        </p>
      </form>
    </div>
  );
}
