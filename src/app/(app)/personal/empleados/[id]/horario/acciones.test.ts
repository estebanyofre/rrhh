import { DomainError } from "@/domain/shared/DomainError";
import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { fechaISOdeTexto } from "./fechas";
import { guardarHorario, previsualizarHorario } from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  configurarHorario: vi.fn(),
  agregarExcepcionHorario: vi.fn(),
  previsualizarDefinicion: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

const definicionValida = {
  vigenteDesde: "2026-01-05",
  semanasCiclo: 1,
  reglasSemanales: [{ diaSemana: 1, semanaCiclo: 1, tramos: [{ desde: 540, hasta: 1020 }] }],
  reglasMensuales: [],
  excepciones: [],
};

it.each([
  ["2026-01-05", "2026-01-05"],
  ["05/01/2026", "2026-01-05"],
  ["", ""],
  ["5/1/2026", ""],
  ["32/01/2026", ""],
  ["29/02/2025", ""],
])("convierte la fecha DD/MM/AAAA %s a ISO %s", (texto, iso) => {
  expect(fechaISOdeTexto(texto)).toBe(iso);
});

it("UC-41: RRHH guarda la definición del formulario como nueva vigencia", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.configurarHorario.mockResolvedValue(undefined);
  const form = new FormData();
  form.set("vigenteDesde", "05/01/2026");
  form.set("definicion", JSON.stringify(definicionValida));
  await guardarHorario(7, {}, form);
  expect(mocks.configurarHorario).toHaveBeenCalledWith(actor, 7, definicionValida);
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/personal/empleados/7");
});

it("UC-41: una fecha de inicio inválida no llega a persistir", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  const form = new FormData();
  form.set("vigenteDesde", "05/01/26");
  form.set("definicion", JSON.stringify(definicionValida));
  const resultado = await guardarHorario(7, {}, form);
  expect(resultado).toHaveProperty("error");
  expect(mocks.configurarHorario).not.toHaveBeenCalled();
});

it("UC-41: los errores HOR-* se traducen a mensajes del formulario", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.configurarHorario.mockRejectedValue(new DomainError("HOR-VIGENCIA-SOLAPADA"));
  const form = new FormData();
  form.set("vigenteDesde", "05/01/2026");
  form.set("definicion", JSON.stringify(definicionValida));
  const resultado = await guardarHorario(7, {}, form);
  expect(resultado).toMatchObject({ error: "La fecha nueva debe ser posterior al inicio del horario vigente." });
});

it("UC-41 · RN-AUT-03: sin permiso no guarda", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  const form = new FormData();
  form.set("vigenteDesde", "05/01/2026");
  form.set("definicion", JSON.stringify(definicionValida));
  const resultado = await guardarHorario(7, {}, form);
  expect(resultado).toHaveProperty("error");
  expect(mocks.configurarHorario).not.toHaveBeenCalled();
});

it("UC-41: previsualiza la definición con la vigencia y el rango convertidos a ISO", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.previsualizarDefinicion.mockResolvedValue([{ fecha: "2026-01-05", minutos: 420, fuente: "SEMANAL", tramos: [] }]);
  const vista = await previsualizarHorario(7, JSON.stringify(definicionValida), "05/01/2026", "05/01/2026", "11/01/2026");
  expect(mocks.previsualizarDefinicion).toHaveBeenCalledWith(actor, 7,
    { ...definicionValida, vigenteDesde: "2026-01-05", vigenteHasta: null }, "2026-01-05", "2026-01-11");
  expect(vista).toMatchObject({ jornadas: [{ fecha: "2026-01-05", minutos: 420 }] });
});

it("UC-41: un rango inválido no consulta la previsualización", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  const vista = await previsualizarHorario(7, JSON.stringify(definicionValida), "05/01/2026", "05/01/2026", "");
  expect(vista).toHaveProperty("error");
  expect(mocks.previsualizarDefinicion).not.toHaveBeenCalled();
});
