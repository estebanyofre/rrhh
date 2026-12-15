import { beforeEach, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import {
  confirmarImportacionFeriados, confirmarMasivamenteJornada, consultarConfirmacionFeriado,
  guardarConfirmacionFeriado, guardarDiaCalendario, previsualizarImportacionFeriados,
} from "./acciones";

/**
 * TK-68 · UC-75 (RN-LIQ-47) y UC-76 (RN-LIQ-48): las acciones convierten el
 * formulario (fecha DD/MM/AAAA o del selector, tramos HH:MM) al contrato del
 * caso de uso y traducen los errores estables a mensajes para la pantalla.
 */

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  guardarDiaCalendario: vi.fn(),
  corregirDiaCalendario: vi.fn(),
  eliminarDiaCalendario: vi.fn(),
  guardarConfirmacionFeriado: vi.fn(),
  consultarConfirmacionFeriado: vi.fn(),
  confirmarMasivamenteJornada: vi.fn(),
  previsualizarImportacionFeriados: vi.fn(),
  confirmarImportacionFeriados: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, liquidacion: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

const rrhh = unUsuario({ perfil: "RRHH" });

function formulario(datos: Record<string, string>): FormData {
  const form = new FormData();
  for (const [campo, valor] of Object.entries(datos)) form.set(campo, valor);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(rrhh);
});

it("TK-68 · UC-75: el alta convierte la fecha DD/MM/AAAA a ISO y persiste el día", async () => {
  mocks.guardarDiaCalendario.mockResolvedValue(undefined);
  await expect(guardarDiaCalendario({}, formulario({
    operacion: "alta", fecha: "08/12/2026", nombre: "  Día de la Inmaculada Concepción  ", tipo: "FERIADO_NACIONAL",
  }))).resolves.toMatchObject({ guardado: "alta" });
  expect(mocks.guardarDiaCalendario).toHaveBeenCalledWith(rrhh, {
    fecha: "2026-12-08", nombre: "Día de la Inmaculada Concepción", tipo: "FERIADO_NACIONAL", pagaSiNoTrabaja: false,
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/liquidacion/feriados");
});

it("TK-68 · UC-75: la corrección solo manda nombre y tipo; la fecha no viaja", async () => {
  mocks.corregirDiaCalendario.mockResolvedValue(undefined);
  await expect(guardarDiaCalendario({}, formulario({
    operacion: "corregir", id: "3", nombre: "Navidad (se traslada)", tipo: "DIA_NO_LABORABLE",
  }))).resolves.toMatchObject({ guardado: "correccion" });
  expect(mocks.corregirDiaCalendario).toHaveBeenCalledWith(rrhh, 3, {
    nombre: "Navidad (se traslada)", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: false,
  });
});

it("TK-103 · UC-75: el alta de un día no laborable con la casilla marcada persiste pagaSiNoTrabaja", async () => {
  mocks.guardarDiaCalendario.mockResolvedValue(undefined);
  await expect(guardarDiaCalendario({}, formulario({
    operacion: "alta", fecha: "24/12/2026", nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: "1",
  }))).resolves.toMatchObject({ guardado: "alta" });
  expect(mocks.guardarDiaCalendario).toHaveBeenCalledWith(rrhh, {
    fecha: "2026-12-24", nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: true,
  });
});

it("TK-103 · UC-75: la corrección manda la marca de pago del día no laborable", async () => {
  mocks.corregirDiaCalendario.mockResolvedValue(undefined);
  await guardarDiaCalendario({}, formulario({
    operacion: "corregir", id: "4", nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: "1",
  }));
  expect(mocks.corregirDiaCalendario).toHaveBeenCalledWith(rrhh, 4, {
    nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: true,
  });
});

it("TK-103 · UC-76: la confirmación masiva manda día, empleados, motivo y reemplazar, y devuelve los salteos", async () => {
  mocks.confirmarMasivamenteJornada.mockResolvedValue({
    confirmadas: [7], sinJornada: [8], yaConfirmadas: [9],
  });
  const form = formulario({ calendarioId: "3", motivo: "  Jornada programada  ", reemplazar: "1" });
  form.append("empleadoIds", "7");
  form.append("empleadoIds", "8");
  form.append("empleadoIds", "9");

  await expect(confirmarMasivamenteJornada({}, form)).resolves.toMatchObject({
    resultado: { confirmadas: [7], sinJornada: [8], yaConfirmadas: [9] },
  });
  expect(mocks.confirmarMasivamenteJornada).toHaveBeenCalledWith(rrhh, {
    calendarioId: 3, empleadoIds: [7, 8, 9], motivo: "Jornada programada", reemplazar: true,
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/liquidacion/feriados");
});

it("TK-103 · UC-102: previsualizar devuelve la vista previa y confirmar importa solo las fechas elegidas", async () => {
  const previa = {
    anio: 2027,
    dias: [
      { fecha: "2027-01-01", nombre: "Año Nuevo", tipo: "FERIADO_NACIONAL" as const, yaExiste: false },
      { fecha: "2027-03-24", nombre: "Día de la Memoria", tipo: "FERIADO_NACIONAL" as const, yaExiste: true },
    ],
    avisos: ["Se ignoró un día con tipo «otro»."],
  };
  mocks.previsualizarImportacionFeriados.mockResolvedValue(previa);
  await expect(previsualizarImportacionFeriados({}, formulario({ anio: "2027" })))
    .resolves.toMatchObject({ previsualizacion: previa });
  expect(mocks.previsualizarImportacionFeriados).toHaveBeenCalledWith(rrhh, 2027);

  mocks.confirmarImportacionFeriados.mockResolvedValue({
    insertados: 1, yaExistentes: ["2027-03-24"], noEncontradas: ["2027-12-31"],
  });
  const form = formulario({ anio: "2027" });
  form.append("fechas", "2027-01-01");
  form.append("fechas", "2027-03-24");
  form.append("fechas", "2027-12-31");
  await expect(confirmarImportacionFeriados({}, form)).resolves.toMatchObject({
    resultado: { insertados: 1, yaExistentes: ["2027-03-24"], noEncontradas: ["2027-12-31"] },
  });
  expect(mocks.confirmarImportacionFeriados).toHaveBeenCalledWith(
    rrhh, 2027, ["2027-01-01", "2027-03-24", "2027-12-31"],
  );
});

it("TK-103 · UC-102: si la fuente falla, el mensaje indica que se pueden cargar manualmente", async () => {
  mocks.previsualizarImportacionFeriados.mockRejectedValue(new DomainError("FER-IMPORTACION-NO-DISPONIBLE"));
  await expect(previsualizarImportacionFeriados({}, formulario({ anio: "2027" }))).resolves.toMatchObject({
    error: "No se pudo consultar la fuente de feriados; podés cargarlos manualmente.",
  });
});

it("TK-103 · UC-76/UC-102: sin feriados:administrar no confirma masivamente ni importa", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD" }));

  const formMasiva = formulario({ calendarioId: "3", motivo: "Intento" });
  formMasiva.append("empleadoIds", "7");
  await expect(confirmarMasivamenteJornada({}, formMasiva)).resolves.toMatchObject({
    error: expect.stringMatching(/permiso/),
  });
  await expect(previsualizarImportacionFeriados({}, formulario({ anio: "2027" })))
    .resolves.toMatchObject({ error: expect.stringMatching(/permiso/) });
  await expect(confirmarImportacionFeriados({}, formulario({ anio: "2027" })))
    .resolves.toMatchObject({ error: expect.stringMatching(/permiso/) });

  expect(mocks.confirmarMasivamenteJornada).not.toHaveBeenCalled();
  expect(mocks.previsualizarImportacionFeriados).not.toHaveBeenCalled();
  expect(mocks.confirmarImportacionFeriados).not.toHaveBeenCalled();
});

it("TK-68 · UC-75: la eliminación manda solo el id del día", async () => {
  mocks.eliminarDiaCalendario.mockResolvedValue(undefined);
  await expect(guardarDiaCalendario({}, formulario({
    operacion: "eliminar", id: "3",
  }))).resolves.toMatchObject({ guardado: "eliminacion" });
  expect(mocks.eliminarDiaCalendario).toHaveBeenCalledWith(rrhh, 3);
});

it("TK-68 · UC-75: una fecha duplicada ya cargada se traduce sin persistir de nuevo", async () => {
  mocks.guardarDiaCalendario.mockRejectedValue(new DomainError("FER-CALENDARIO-DUPLICADO"));
  await expect(guardarDiaCalendario({}, formulario({
    operacion: "alta", fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL",
  }))).resolves.toMatchObject({ error: expect.stringMatching(/ya está cargada/) });
});

it("TK-68 · UC-76: los tramos HH:MM viajan en minutos y el que cruza medianoche conserva su forma", async () => {
  mocks.guardarConfirmacionFeriado.mockResolvedValue(undefined);
  const form = formulario({ empleado: "7", calendarioId: "3", motivo: "Turno noche" });
  form.append("tramoDesde", "22:00");
  form.append("tramoHasta", "04:00");
  form.append("tramoDesde", "08:00");
  form.append("tramoHasta", "24:00");

  await expect(guardarConfirmacionFeriado({}, form)).resolves.toMatchObject({ guardado: true });
  expect(mocks.guardarConfirmacionFeriado).toHaveBeenCalledWith(rrhh, {
    empleadoId: 7,
    calendarioId: 3,
    tramos: [{ desde: 1320, hasta: 240 }, { desde: 480, hasta: 1440 }],
    motivo: "Turno noche",
  });
});

it("TK-68 · UC-76: confirmar que no trabajó viaja con tramos vacíos aunque queden horarios en pantalla", async () => {
  mocks.guardarConfirmacionFeriado.mockResolvedValue(undefined);
  const form = formulario({ empleado: "7", calendarioId: "3", motivo: "No trabajó", sinTrabajo: "1" });
  form.append("tramoDesde", "08:00");
  form.append("tramoHasta", "12:00");

  await guardarConfirmacionFeriado({}, form);
  expect(mocks.guardarConfirmacionFeriado).toHaveBeenCalledWith(rrhh, expect.objectContaining({ tramos: [] }));
});

it("TK-68 · UC-76: una hora inválida se rechaza antes de persistir", async () => {
  const form = formulario({ empleado: "7", calendarioId: "3", motivo: "Turno" });
  form.append("tramoDesde", "25:00");
  form.append("tramoHasta", "12:00");

  await expect(guardarConfirmacionFeriado({}, form)).resolves.toMatchObject({
    error: expect.stringMatching(/horas válidas/),
  });
  expect(mocks.guardarConfirmacionFeriado).not.toHaveBeenCalled();
});

it("TK-68 · UC-76: los tramos solapados devuelven el mensaje concreto del dominio", async () => {
  mocks.guardarConfirmacionFeriado.mockRejectedValue(new DomainError("FER-CONFIRMACION-TRAMO-SOLAPADO"));
  const form = formulario({ empleado: "7", calendarioId: "3", motivo: "Turno" });
  form.append("tramoDesde", "08:00");
  form.append("tramoHasta", "12:00");

  await expect(guardarConfirmacionFeriado({}, form)).resolves.toMatchObject({
    error: expect.stringMatching(/solapan/),
  });
});

it("TK-68 · RN-AUT-03: sin feriados:administrar no persiste ni consulta", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD" }));

  await expect(guardarDiaCalendario({}, formulario({
    operacion: "alta", fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL",
  }))).resolves.toMatchObject({ error: expect.stringMatching(/permiso/) });

  const form = formulario({ empleado: "7", calendarioId: "3", motivo: "Intento" });
  await expect(guardarConfirmacionFeriado({}, form)).resolves.toMatchObject({
    error: expect.stringMatching(/permiso/),
  });

  await expect(consultarConfirmacionFeriado(7, 3)).resolves.toBeNull();
  expect(mocks.guardarDiaCalendario).not.toHaveBeenCalled();
  expect(mocks.guardarConfirmacionFeriado).not.toHaveBeenCalled();
  expect(mocks.consultarConfirmacionFeriado).not.toHaveBeenCalled();
});
