import { beforeEach, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { guardarFranjaNocturnaCategoria } from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  consultarHistorialCategoria: vi.fn(),
  configurarFranjaNocturnaCategoria: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.configurarFranjaNocturnaCategoria.mockResolvedValue(undefined);
  mocks.consultarHistorialCategoria.mockResolvedValue({
    id: "3", codigo: "TEC", nombre: "Técnico", modalidad: "MENSUAL", activa: true, precios: [],
  });
});

const formulario = (cambios: Record<string, string> = {}) => {
  const datos = new FormData();
  const valores = {
    desde: "21:00", hasta: "06:00", vigenteDesde: "2027-01-01", motivo: "Franja inicial", ...cambios,
  };
  for (const [campo, valor] of Object.entries(valores)) datos.set(campo, valor);
  return datos;
};

/** TK-68 · UC-77: RRHH configura la franja nocturna de la categoría desde su pantalla. */
it("TK-68 · UC-77: guarda la franja legal 21:00–06:00 en minutos y revalida", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  await expect(guardarFranjaNocturnaCategoria(3, {}, formulario())).resolves.toEqual({ guardado: true });
  expect(mocks.configurarFranjaNocturnaCategoria).toHaveBeenCalledWith(actor, {
    categoriaId: 3, desdeMinutos: 1260, hastaMinutos: 360,
    vigenteDesde: "2027-01-01", motivo: "Franja inicial",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/personal/categorias/3/franja-nocturna");
});

it("TK-68 · RN-LIQ-49: una extensión más favorable (20:00–07:00) se guarda en minutos", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  await expect(guardarFranjaNocturnaCategoria(3, {}, formulario({ desde: "20:00", hasta: "07:00" })))
    .resolves.toEqual({ guardado: true });
  expect(mocks.configurarFranjaNocturnaCategoria).toHaveBeenCalledWith(actor, expect.objectContaining({
    desdeMinutos: 1200, hastaMinutos: 420,
  }));
});

it("TK-68 · RN-LIQ-49: una franja reducida conserva los datos y muestra el error sin guardar", async () => {
  mocks.configurarFranjaNocturnaCategoria.mockRejectedValue(
    new DomainError("LIQ-FRANJA-NOCTURNA-REDUCIDA"),
  );
  await expect(guardarFranjaNocturnaCategoria(3, {}, formulario({ desde: "22:00" })))
    .resolves.toMatchObject({
      datos: expect.objectContaining({ desde: "22:00", hasta: "06:00" }),
      error: expect.stringContaining("no puede reducir"),
    });
});

it("TK-68: una hora inválida se rechaza antes de guardar", async () => {
  await expect(guardarFranjaNocturnaCategoria(3, {}, formulario({ desde: "25:00" })))
    .resolves.toMatchObject({ error: expect.stringContaining("hora") });
  expect(mocks.configurarFranjaNocturnaCategoria).not.toHaveBeenCalled();
});

it("TK-68 · UC-77 · RN-AUT-03: sin categorias:administrar no guarda", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  await expect(guardarFranjaNocturnaCategoria(3, {}, formulario()))
    .resolves.toMatchObject({ error: expect.stringContaining("permiso") });
  expect(mocks.configurarFranjaNocturnaCategoria).not.toHaveBeenCalled();
});
