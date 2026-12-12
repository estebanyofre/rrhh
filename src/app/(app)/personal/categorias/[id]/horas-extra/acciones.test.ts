import { beforeEach, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { guardarHorasExtraCategoria } from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  consultarHistorialCategoria: vi.fn(),
  configurarHorasExtraCategoria: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.configurarHorasExtraCategoria.mockResolvedValue(undefined);
});

const categoria = (modalidad: string) => ({
  id: "3", codigo: "TEC", nombre: "Técnico", modalidad, activa: true, precios: [],
});

const formulario = (cambios: Record<string, string> = {}) => {
  const datos = new FormData();
  const valores = {
    alcance: "DIARIO", umbralMinutos: "480", divisorHoras: "240",
    vigenteDesde: "2027-01-01", motivo: "Criterio inicial", ...cambios,
  };
  for (const [campo, valor] of Object.entries(valores)) datos.set(campo, valor);
  return datos;
};

/** TK-67: RRHH configura las horas extra de la categoría desde su pantalla. */
it("TK-67: guarda el criterio diario con divisor de la categoría mensual y revalida", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.consultarHistorialCategoria.mockResolvedValue(categoria("MENSUAL"));
  await expect(guardarHorasExtraCategoria(3, {}, formulario())).resolves.toEqual({ guardado: true });
  expect(mocks.configurarHorasExtraCategoria).toHaveBeenCalledWith(actor, {
    categoriaId: 3, modalidadCategoria: "MENSUAL", alcance: "DIARIO",
    umbralMinutos: 480, divisorHoras: 240, vigenteDesde: "2027-01-01", motivo: "Criterio inicial",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/personal/categorias/3/horas-extra");
});

it("TK-67: la categoría horaria guarda el criterio mensual sin divisor", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.consultarHistorialCategoria.mockResolvedValue(categoria("HORARIA"));
  const datos = formulario({ alcance: "MENSUAL", umbralMinutos: "11520", divisorHoras: "" });
  await expect(guardarHorasExtraCategoria(3, {}, datos)).resolves.toEqual({ guardado: true });
  expect(mocks.configurarHorasExtraCategoria).toHaveBeenCalledWith(actor, expect.objectContaining({
    modalidadCategoria: "HORARIA", alcance: "MENSUAL", umbralMinutos: 11520, divisorHoras: null,
  }));
});

it("TK-67: la categoría mensual sin divisor se rechaza antes de guardar", async () => {
  mocks.consultarHistorialCategoria.mockResolvedValue(categoria("MENSUAL"));
  await expect(guardarHorasExtraCategoria(3, {}, formulario({ divisorHoras: "" })))
    .resolves.toMatchObject({ error: expect.stringContaining("divisor") });
  expect(mocks.configurarHorasExtraCategoria).not.toHaveBeenCalled();
});

it("TK-67 · RN-AUT-03: sin categorias:administrar no guarda", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  await expect(guardarHorasExtraCategoria(3, {}, formulario()))
    .resolves.toMatchObject({ error: expect.stringContaining("permiso") });
  expect(mocks.configurarHorasExtraCategoria).not.toHaveBeenCalled();
});

it("TK-67: una vigencia solapada conserva los datos cargados y muestra el error", async () => {
  mocks.consultarHistorialCategoria.mockResolvedValue(categoria("MENSUAL"));
  mocks.configurarHorasExtraCategoria.mockRejectedValue(
    new DomainError("LIQ-HORAS-EXTRA-VIGENCIA-SOLAPADA"),
  );
  await expect(guardarHorasExtraCategoria(3, {}, formulario()))
    .resolves.toMatchObject({
      datos: expect.objectContaining({ umbralMinutos: "480" }),
      error: expect.stringContaining("después"),
    });
});
