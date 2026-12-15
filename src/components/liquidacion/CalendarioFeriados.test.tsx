import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { ConfirmacionFeriadoVista, DiaCalendarioVista } from "@/application/liquidacion/CalendarioFeriados";
import { hoyISO, mesEnMinuscula } from "@/components/ui/fechas";
import {
  CalendarioFeriados,
  type EstadoCalendarioFeriados,
  type EstadoFormularioConfirmacionFeriado,
} from "./CalendarioFeriados";

/**
 * TK-68 · UC-75 (RN-LIQ-47) y UC-76 (RN-LIQ-48): calendario de feriados de la
 * empresa y confirmación/corrección de tramos efectivos en un feriado
 * nacional. El componente es desacoplado: recibe los días y los empleados ya
 * cargados en el servidor y las acciones como props.
 */

const dias: readonly DiaCalendarioVista[] = [
  { id: 3, fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL", pagaSiNoTrabaja: false },
  { id: 4, fecha: "2026-12-24", nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: false },
];

const empleados = [{ id: "7", legajo: "123", apellido: "Pérez", nombres: "Ana" }];

const confirmacionConTrabajo: ConfirmacionFeriadoVista = {
  confirmacionId: 11,
  empleadoId: 7 as never,
  calendarioId: 3,
  fecha: "2026-12-25",
  tipo: "FERIADO_NACIONAL",
  nombre: "Navidad",
  tramos: [{ desde: 480, hasta: 720 }],
  minutosEfectivos: 240,
  estado: "CONFIRMADA_CON_TRABAJO",
  motivo: "Turno mañana confirmado",
  confirmadoPor: "usuario-rrhh" as never,
  confirmadoEn: "2026-12-26T12:00:00Z",
};

type ConsultarConfirmacion = (
  empleadoId: number,
  calendarioId: number,
) => Promise<ConfirmacionFeriadoVista | null>;

function preparar(
  consultarConfirmacion: ConsultarConfirmacion = async () => null,
  diasPersonalizados?: readonly DiaCalendarioVista[],
) {
  const accionDia = vi.fn<
    (estado: EstadoCalendarioFeriados, datos: FormData) => Promise<EstadoCalendarioFeriados>
  >(async () => ({}));
  const accionConfirmacion = vi.fn<
    (estado: EstadoFormularioConfirmacionFeriado, datos: FormData) => Promise<EstadoFormularioConfirmacionFeriado>
  >(async () => ({}));
  render(
    <CalendarioFeriados
      dias={diasPersonalizados ?? dias}
      empleados={empleados}
      accionDia={accionDia}
      accionConfirmacion={accionConfirmacion}
      consultarConfirmacion={consultarConfirmacion}
    />,
  );
  return { accionDia, accionConfirmacion, consultarConfirmacion };
}

it("TK-68 · UC-75: lista los días con la fecha en DD/MM/AAAA y el tipo legible", () => {
  preparar();
  expect(screen.getByRole("cell", { name: "25/12/2026" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "24/12/2026" })).toBeInTheDocument();
  expect(screen.getByText("Navidad")).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "Feriado nacional" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "Día no laborable" })).toBeInTheDocument();
});

it("TK-68 · UC-75: el alta pide fecha DD/MM/AAAA, nombre y tipo y envía ISO", async () => {
  const usuario = userEvent.setup();
  const { accionDia } = preparar();

  const fechaDelDia = screen.getByLabelText("Fecha del día") as HTMLInputElement;
  expect(fechaDelDia.type).toBe("text");
  expect(fechaDelDia.placeholder).toBe("DD/MM/AAAA");

  await usuario.type(fechaDelDia, "08/12/2026");
  expect(fechaDelDia).toHaveValue("08/12/2026");
  await usuario.type(screen.getByLabelText("Nombre del día"), "Día de la Inmaculada Concepción");
  await usuario.selectOptions(screen.getByLabelText("Tipo de día"), "FERIADO_NACIONAL");
  await usuario.click(screen.getByRole("button", { name: "Agregar al calendario" }));

  const datos = accionDia.mock.calls[0]![1] as FormData;
  expect(datos.get("operacion")).toBe("alta");
  expect(datos.get("fecha")).toBe("2026-12-08");
  expect(datos.get("nombre")).toBe("Día de la Inmaculada Concepción");
  expect(datos.get("tipo")).toBe("FERIADO_NACIONAL");
});

it("TK-104 · ADR 0008: el alta acepta un día elegido del calendario y envía ISO", async () => {
  const usuario = userEvent.setup();
  const { accionDia } = preparar();

  await usuario.click(screen.getByRole("button", { name: "Abrir calendario" }));
  const dialog = screen.getByRole("dialog", { name: "Calendario" });
  const [anioHoy, mesHoy] = hoyISO().split("-") as [string, string];
  await usuario.click(within(dialog).getByRole("button", {
    name: `15 de ${mesEnMinuscula(Number(mesHoy))} de ${anioHoy}`,
  }));
  await usuario.type(screen.getByLabelText("Nombre del día"), "Día elegido");
  await usuario.click(screen.getByRole("button", { name: "Agregar al calendario" }));

  expect(screen.getByLabelText("Fecha del día")).toHaveValue(`15/${mesHoy}/${anioHoy}`);
  expect((accionDia.mock.calls[0]![1] as FormData).get("fecha")).toBe(`${anioHoy}-${mesHoy}-15`);
});

it("TK-68 · UC-75: la corrección cambia nombre y tipo, pero la fecha cargada no se mueve", async () => {
  const usuario = userEvent.setup();
  const { accionDia } = preparar();

  await usuario.click(screen.getByRole("button", { name: "Corregir Navidad" }));
  expect(screen.getByText(/La fecha 25\/12\/2026 no se cambia/)).toBeInTheDocument();

  await usuario.clear(screen.getByLabelText("Nombre del día Navidad"));
  await usuario.type(screen.getByLabelText("Nombre del día Navidad"), "Navidad (se traslada)");
  await usuario.selectOptions(screen.getByLabelText("Tipo del día Navidad"), "DIA_NO_LABORABLE");
  await usuario.click(screen.getByRole("button", { name: "Guardar corrección de Navidad" }));

  const datos = accionDia.mock.calls[0]![1] as FormData;
  expect(datos.get("operacion")).toBe("corregir");
  expect(datos.get("id")).toBe("3");
  expect(datos.get("nombre")).toBe("Navidad (se traslada)");
  expect(datos.get("tipo")).toBe("DIA_NO_LABORABLE");
  expect(datos.get("fecha")).toBeNull();
});

it("TK-68 · UC-75: eliminar un día pide confirmación antes de enviar", async () => {
  const usuario = userEvent.setup();
  const { accionDia } = preparar();

  await usuario.click(screen.getByRole("button", { name: "Eliminar Navidad" }));
  expect(accionDia).not.toHaveBeenCalled();
  expect(screen.getByText(/Al eliminar un día con confirmaciones/)).toBeInTheDocument();

  await usuario.click(screen.getByRole("button", { name: "Confirmar eliminación de Navidad" }));
  const datos = accionDia.mock.calls[0]![1] as FormData;
  expect(datos.get("operacion")).toBe("eliminar");
  expect(datos.get("id")).toBe("3");
});

it("TK-103 · UC-76: avisa que el pago se calcula al generar la planilla según los porcentajes configurados", () => {
  preparar();
  expect(screen.getAllByText(/Al generar la planilla, el pago se calcula/).length).toBeGreaterThan(0);
  expect(document.body.textContent).not.toMatch(/todavía no se calcula automáticamente/);
  expect(screen.getByText(/registra las horas efectivas/)).toBeInTheDocument();
});

it("TK-103 · UC-76: los feriados nacionales y los días no laborables se ofrecen para confirmar trabajo", () => {
  preparar();
  const opciones = Array.from(
    (screen.getByLabelText("Día especial") as HTMLSelectElement).options,
  ).map((opcion) => opcion.value);
  expect(opciones).toContain("3");
  expect(opciones).toContain("4");
});

it("TK-103 · UC-75: el listado muestra la marca de pago del día no laborable", () => {
  preparar(async () => null, [
    { id: 5, fecha: "2026-12-24", nombre: "Nochebuena paga", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: true },
    { id: 6, fecha: "2026-12-26", nombre: "Día siguiente", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: false },
  ]);
  expect(screen.getByRole("cell", { name: "Se paga si no trabaja" })).toBeInTheDocument();
  expect(screen.getByRole("columnheader", { name: "Pago" })).toBeInTheDocument();
});

it("TK-103 · UC-75: el alta solo habilita «paga aunque no se trabaje» en un día no laborable y la envía marcada", async () => {
  const usuario = userEvent.setup();
  const { accionDia } = preparar();

  const casilla = screen.getByLabelText(/Se paga aunque no se trabaje/);
  expect(casilla).toBeDisabled();
  await usuario.selectOptions(screen.getByLabelText("Tipo de día"), "DIA_NO_LABORABLE");
  expect(casilla).not.toBeDisabled();

  await usuario.type(screen.getByLabelText("Fecha del día"), "24/12/2026");
  await usuario.type(screen.getByLabelText("Nombre del día"), "Nochebuena");
  await usuario.click(casilla);
  await usuario.click(screen.getByRole("button", { name: "Agregar al calendario" }));

  const datos = accionDia.mock.calls[0]![1] as FormData;
  expect(datos.get("tipo")).toBe("DIA_NO_LABORABLE");
  expect(datos.get("pagaSiNoTrabaja")).toBe("1");
});

it("TK-103 · UC-75: la corrección de un día no laborable muestra y puede quitar la marca de pago", async () => {
  const usuario = userEvent.setup();
  const { accionDia } = preparar(async () => null, [
    { id: 5, fecha: "2026-12-24", nombre: "Nochebuena paga", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: true },
  ]);

  await usuario.click(screen.getByRole("button", { name: "Corregir Nochebuena paga" }));
  const formulario = within(screen.getByRole("form", { name: "Corregir Nochebuena paga" }));
  const casilla = formulario.getByLabelText(/Se paga aunque no se trabaje/) as HTMLInputElement;
  expect(casilla).not.toBeDisabled();
  expect(casilla.checked).toBe(true);

  await usuario.click(casilla);
  await usuario.click(screen.getByRole("button", { name: "Guardar corrección de Nochebuena paga" }));

  const datos = accionDia.mock.calls[0]![1] as FormData;
  expect(datos.get("pagaSiNoTrabaja")).toBeNull();
});

it("TK-68 · UC-76: confirma varios tramos efectivos con pausas entre ellos y motivo obligatorio", async () => {
  const usuario = userEvent.setup();
  const { accionConfirmacion } = preparar();

  await usuario.selectOptions(screen.getByLabelText("Empleado"), "7");
  await usuario.selectOptions(screen.getByLabelText("Día especial"), "3");
  await usuario.type(screen.getByLabelText("Tramo 1 desde (HH:MM)"), "08:00");
  await usuario.type(screen.getByLabelText("Tramo 1 hasta (HH:MM)"), "12:00");
  await usuario.click(screen.getByRole("button", { name: "Agregar tramo" }));
  await usuario.type(screen.getByLabelText("Tramo 2 desde (HH:MM)"), "13:00");
  await usuario.type(screen.getByLabelText("Tramo 2 hasta (HH:MM)"), "17:00");
  await usuario.type(screen.getByLabelText("Motivo de la confirmación"), "Confirmado por parte");
  await usuario.click(screen.getByRole("button", { name: "Guardar confirmación" }));

  const datos = accionConfirmacion.mock.calls[0]![1] as FormData;
  expect(datos.get("empleado")).toBe("7");
  expect(datos.get("calendarioId")).toBe("3");
  expect(datos.getAll("tramoDesde")).toEqual(["08:00", "13:00"]);
  expect(datos.getAll("tramoHasta")).toEqual(["12:00", "17:00"]);
  expect(datos.get("motivo")).toBe("Confirmado por parte");
  expect(datos.get("sinTrabajo")).toBeNull();
});

it("TK-68 · UC-76: confirmar que no trabajó deshabilita los tramos y envía la marca sin trabajo", async () => {
  const usuario = userEvent.setup();
  const { accionConfirmacion } = preparar();

  await usuario.selectOptions(screen.getByLabelText("Empleado"), "7");
  await usuario.selectOptions(screen.getByLabelText("Día especial"), "3");
  await usuario.click(screen.getByLabelText(/Confirmo que no trabajó/));
  expect(screen.getByLabelText("Tramo 1 desde (HH:MM)")).toBeDisabled();
  await usuario.type(screen.getByLabelText("Motivo de la confirmación"), "No trabajó el feriado");
  await usuario.click(screen.getByRole("button", { name: "Guardar confirmación" }));

  const datos = accionConfirmacion.mock.calls[0]![1] as FormData;
  expect(datos.get("sinTrabajo")).toBe("1");
  expect(datos.getAll("tramoDesde")).toEqual([]);
});

it("TK-68 · UC-76: muestra la confirmación guardada y precarga sus tramos para corregir", async () => {
  const usuario = userEvent.setup();
  const consultarConfirmacion = vi.fn(
    async (): Promise<ConfirmacionFeriadoVista | null> => confirmacionConTrabajo,
  );
  preparar(consultarConfirmacion);

  await usuario.selectOptions(screen.getByLabelText("Empleado"), "7");
  await usuario.selectOptions(screen.getByLabelText("Día especial"), "3");

  expect(await screen.findByText(/Confirmada con trabajo/)).toBeInTheDocument();
  expect(screen.getByText(/240 minutos efectivos/)).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.getByLabelText("Tramo 1 desde (HH:MM)")).toHaveValue("08:00");
    expect(screen.getByLabelText("Tramo 1 hasta (HH:MM)")).toHaveValue("12:00");
  });
  expect(consultarConfirmacion).toHaveBeenCalledWith(7, 3);
});

it("TK-68 · UC-76: un tramo que cruza medianoche aclara cuánto del total cae el día siguiente y cuánto hasta medianoche", async () => {
  const usuario = userEvent.setup();
  const cruzada: ConfirmacionFeriadoVista = {
    ...confirmacionConTrabajo,
    tramos: [{ desde: 1320, hasta: 240 }],
    minutosEfectivos: 360,
  };
  preparar(async () => cruzada);

  await usuario.selectOptions(screen.getByLabelText("Empleado"), "7");
  await usuario.selectOptions(screen.getByLabelText("Día especial"), "3");

  expect(await screen.findByText(/360 minutos efectivos en total/)).toBeInTheDocument();
  expect(screen.getByText(/incluye 240 minutos del día siguiente/)).toBeInTheDocument();
  expect(screen.getByText(/120 minutos hasta medianoche corresponden a este día/)).toBeInTheDocument();
});

it("TK-68 · UC-76: sin confirmación guardada lo distingue de confirmar que no trabajó", async () => {
  const usuario = userEvent.setup();
  preparar(async () => null);

  await usuario.selectOptions(screen.getByLabelText("Empleado"), "7");
  await usuario.selectOptions(screen.getByLabelText("Día especial"), "3");

  expect(await screen.findByText(/Sin confirmar/)).toBeInTheDocument();
  expect(screen.getByText(/todavía no hay ninguna confirmación/)).toBeInTheDocument();
});

it("TK-68 · UC-76: un tramo que cruza medianoche se registra en este feriado sin marcar otra fecha", () => {
  preparar();
  expect(screen.getByText(/cruza medianoche/)).toBeInTheDocument();
  expect(screen.getByText(/solo los de hasta medianoche corresponden a este día/)).toBeInTheDocument();
});
