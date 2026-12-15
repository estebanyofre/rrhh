import { beforeEach, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { DomainError } from "@/domain/shared/DomainError";
import {
  cargarTasa, guardarConcepto, asignarConcepto, guardarPresentismo, guardarPorcentajeDiaEspecial,
} from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  cargarTasaConcepto: vi.fn(),
  crearConcepto: vi.fn(),
  asignarConcepto: vi.fn(),
  configurarPresentismo: vi.fn(),
  guardarPorcentajeDiaEspecial: vi.fn(),
  empresaUnica: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, liquidacion: mocks }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "FINANZAS" }));
  mocks.empresaUnica.mockResolvedValue(5);
});

function formulario(tasa: string) {
  const form = new FormData();
  form.set("conceptoId", "7");
  form.set("tasa", tasa);
  form.set("vigencia", "2027-01");
  return form;
}

it("RN-LIQ-05: la acción informa la vigencia retroactiva después de guardar", async () => {
  mocks.cargarTasaConcepto.mockResolvedValueOnce(true);
  await expect(cargarTasa({}, formulario("11"))).resolves.toEqual({ guardada: true, retroactiva: true });
});

it.each([["11,125", 11125], ["0.001", 1], ["100", 100000]])(
  "UC-28: convierte el porcentaje %s a %i milésimas en el límite de presentación",
  async (texto, milésimas) => {
    await expect(cargarTasa({}, formulario(texto))).resolves.toEqual({ guardada: true });
    expect(mocks.cargarTasaConcepto).toHaveBeenCalledWith(expect.anything(), 7, milésimas, "2027-01-01");
  },
);

it.each(["", "10,1234", "1e2", "-1"])(
  "UC-28: rechaza la tasa textual inválida %s antes de acceder al registro",
  async (texto) => {
    await expect(cargarTasa({}, formulario(texto))).resolves.toMatchObject({ error: expect.any(String) });
    expect(mocks.cargarTasaConcepto).not.toHaveBeenCalled();
  },
);

function formularioConcepto() {
  const form = new FormData();
  form.set("codigo", "PREMIO");
  form.set("nombre", "Premio por producción");
  form.set("tipo", "BONIFICACION");
  form.set("alcance", "EMPLEADO");
  form.set("orden", "5");
  form.set("etapa", "BRUTO");
  form.set("base", "BRUTO_SIN_FALTAS");
  form.set("forma", "PORCENTAJE");
  form.set("valor", "10,5");
  form.set("vigencia", "2027-01");
  return form;
}

it("UC-28 · M4.1: el alta convierte el porcentaje a milésimas y el mes a fecha", async () => {
  await expect(guardarConcepto({}, formularioConcepto())).resolves.toEqual({ guardado: true });
  expect(mocks.crearConcepto).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    empresaId: 5,
    codigo: "PREMIO", nombre: "Premio por producción", tipo: "BONIFICACION", alcance: "EMPLEADO",
    orden: 5,
    vigencia: { etapa: "BRUTO", base: "BRUTO_SIN_FALTAS", forma: "PORCENTAJE", tasa: 10500, montoCentavos: null, vigenteDesde: "2027-01-01" },
  }));
});

it("UC-28 · M4.1: el alta fija convierte el monto textual a centavos", async () => {
  const form = formularioConcepto();
  form.set("forma", "FIJO");
  form.set("valor", "5025,25");
  await expect(guardarConcepto({}, form)).resolves.toEqual({ guardado: true });
  expect(mocks.crearConcepto).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    vigencia: expect.objectContaining({ forma: "FIJO", tasa: null, montoCentavos: 502525 }),
  }));
});

it("UC-28 · M4.1: los errores de validación vuelven junto al campo", async () => {
  const form = formularioConcepto();
  form.set("codigo", "   ");
  await expect(guardarConcepto({}, form)).resolves.toMatchObject({
    errores: { codigo: expect.stringContaining("código") },
  });
  expect(mocks.crearConcepto).not.toHaveBeenCalled();
});

it("UC-28 · M4.1: el valor textual inválido vuelve como error del campo valor", async () => {
  const form = formularioConcepto();
  form.set("valor", "10,1234");
  await expect(guardarConcepto({}, form)).resolves.toMatchObject({
    errores: { valor: expect.any(String) },
  });
  expect(mocks.crearConcepto).not.toHaveBeenCalled();
});

it("UC-28 · M4.1 · RN-LIQ-33: la asignación exige empleado o categoría", async () => {
  const form = new FormData();
  form.set("conceptoId", "9");
  form.set("alcance", "EMPLEADO");
  form.set("vigenciaDesde", "2027-01-01");
  await expect(asignarConcepto({}, form)).resolves.toMatchObject({
    error: expect.stringContaining("Elegí el empleado"),
  });
  expect(mocks.asignarConcepto).not.toHaveBeenCalled();
});

function formularioPresentismo() {
  const form = new FormData();
  form.set("categoriaId", "7");
  form.set("forma", "FIJO");
  form.set("base", "SALARIO_BASICO");
  form.set("valor", "1000,00");
  form.set("vigencia", "2027-01");
  form.set("efecto", "PRORRATEO");
  form.set("prorrateoPor", "HORAS");
  form.set("criterio", "CONFIRMADO");
  return form;
}

it("UC-45 · TK-67: Finanzas guarda el presentismo con efecto y prorrateo por horas", async () => {
  await expect(guardarPresentismo({}, formularioPresentismo())).resolves.toEqual({ guardado: true });
  expect(mocks.configurarPresentismo).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    categoriaId: 7, forma: "FIJO", montoCentavos: 100_000, vigenteDesde: "2027-01-01",
    efecto: "PRORRATEO", prorrateoPor: "HORAS", criterio: "CONFIRMADO",
  }));
});

it("UC-45 · TK-67: sin los campos nuevos se conserva el acceso y el criterio anterior", async () => {
  const form = formularioPresentismo();
  form.delete("efecto");
  form.delete("prorrateoPor");
  form.delete("criterio");
  await expect(guardarPresentismo({}, form)).resolves.toEqual({ guardado: true });
  expect(mocks.configurarPresentismo).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    efecto: undefined, prorrateoPor: undefined, criterio: undefined,
  }));
});

function formularioPorcentaje() {
  const form = new FormData();
  form.set("caso", "FERIADO_TRABAJADO");
  form.set("porcentaje", "12,5");
  form.set("vigencia", "01/01/2027");
  form.set("motivo", "  Validado por el contador  ");
  return form;
}

it("TK-103 · UC-101: convierte el porcentaje a milésimas y la fecha DD/MM/AAAA a ISO, con la empresa del actor", async () => {
  mocks.guardarPorcentajeDiaEspecial.mockResolvedValue(undefined);
  await expect(guardarPorcentajeDiaEspecial({}, formularioPorcentaje())).resolves.toEqual({ guardado: true });
  expect(mocks.guardarPorcentajeDiaEspecial).toHaveBeenCalledWith(expect.anything(), {
    empresaId: 1, caso: "FERIADO_TRABAJADO", milesimas: 12500,
    vigenteDesde: "2027-01-01", motivo: "Validado por el contador",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/liquidacion/conceptos");
});

it("TK-103 · UC-101: un porcentaje fuera de 0–200 vuelve junto al campo sin persistir", async () => {
  const form = formularioPorcentaje();
  form.set("porcentaje", "200,001");
  await expect(guardarPorcentajeDiaEspecial({}, form)).resolves.toMatchObject({
    errores: { porcentaje: expect.stringMatching(/0 y 200/) },
  });
  expect(mocks.guardarPorcentajeDiaEspecial).not.toHaveBeenCalled();
});

it("TK-103 · UC-101: una fecha imposible vuelve junto al campo vigencia", async () => {
  const form = formularioPorcentaje();
  form.set("vigencia", "29/02/2027");
  await expect(guardarPorcentajeDiaEspecial({}, form)).resolves.toMatchObject({
    errores: { vigencia: expect.stringMatching(/DD\/MM\/AAAA/) },
  });
  expect(mocks.guardarPorcentajeDiaEspecial).not.toHaveBeenCalled();
});

it("TK-103 · UC-101: la vigencia solapada del dominio vuelve junto al campo vigencia", async () => {
  mocks.guardarPorcentajeDiaEspecial.mockRejectedValue(new DomainError("FER-PAGO-VIGENCIA-SOLAPADA"));
  await expect(guardarPorcentajeDiaEspecial({}, formularioPorcentaje())).resolves.toMatchObject({
    errores: { vigencia: expect.stringMatching(/solapa/) },
  });
});

it("TK-103 · UC-101 · RN-AUT-03: sin conceptos:administrar no persiste", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD" }));
  await expect(guardarPorcentajeDiaEspecial({}, formularioPorcentaje())).resolves.toMatchObject({
    error: expect.stringMatching(/permiso/),
  });
  expect(mocks.guardarPorcentajeDiaEspecial).not.toHaveBeenCalled();
});

it("UC-28 · M4.1 · RN-LIQ-33: asigna por empleado con vigencia", async () => {
  const form = new FormData();
  form.set("conceptoId", "9");
  form.set("alcance", "EMPLEADO");
  form.set("empleadoId", "7");
  form.set("vigenciaDesde", "2027-01-01");
  await expect(asignarConcepto({}, form)).resolves.toEqual({ asignado: true });
  expect(mocks.asignarConcepto).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    conceptoId: 9, empleadoId: 7, categoriaId: null, vigenteDesde: "2027-01-01", vigenteHasta: null,
  }));
});
