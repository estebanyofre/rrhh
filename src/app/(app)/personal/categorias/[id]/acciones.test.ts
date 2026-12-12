import { expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { guardarEdicion, guardarPrecio, guardarPresentismoCategoria } from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(), cambiarPrecioCategoria: vi.fn(), editarCategoria: vi.fn(),
  configurarPresentismo: vi.fn(), revalidatePath: vi.fn(),
}));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, personal: mocks, liquidacion: mocks }),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

it("UC-11: RRHH carga un precio desde el detalle y la acción actualiza la línea de tiempo", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  const datos = new FormData();
  datos.set("importe", "4200,35");
  datos.set("vigenteDesde", "01/03/2028");
  datos.set("motivo", "Actualización");
  await expect(guardarPrecio(1, {}, datos)).resolves.toEqual({ guardado: true });
  expect(mocks.cambiarPrecioCategoria).toHaveBeenCalledWith(actor, {
    categoriaId: 1, importeCentavos: 420035, vigenteDesde: "2028-03-01", motivo: "Actualización",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/personal/categorias/1");
});

it("UC-10: RRHH edita el nombre, el importe y la fecha desde desde la pantalla de edición", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.editarCategoria.mockResolvedValue(undefined);
  const datos = new FormData();
  datos.set("nombre", "Técnico senior");
  datos.set("importe", "4200,35");
  datos.set("vigenteDesde", "01/03/2028");
  await expect(guardarEdicion(1, {}, datos)).resolves.toEqual({ guardada: true });
  expect(mocks.editarCategoria).toHaveBeenCalledWith(actor, {
    categoriaId: 1, nombre: "Técnico senior", importeCentavos: 420035, vigenteDesde: "2028-03-01",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/personal/categorias/1");
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/personal/categorias");
});

it("RN-CAT-08: la acción informa la vigencia retroactiva después de guardar", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.cambiarPrecioCategoria.mockResolvedValueOnce(true);
  const datos = new FormData();
  datos.set("importe", "4200,35");
  datos.set("vigenteDesde", "01/03/2028");
  await expect(guardarPrecio(1, {}, datos)).resolves.toEqual({ guardado: true, retroactivo: true });
});

it("UC-11 · ADR 0008: el inicio se selecciona con el selector de fecha y un formato de mes se rechaza sin guardar", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.cambiarPrecioCategoria.mockClear();
  const datos = new FormData();
  datos.set("importe", "4200,35");
  datos.set("vigenteDesde", "2028-03");
  await expect(guardarPrecio(1, {}, datos)).resolves.toMatchObject({
    error: expect.stringContaining("primer día del mes"),
  });
  expect(mocks.cambiarPrecioCategoria).not.toHaveBeenCalled();
});

it("RN-CAT-07: si el precio vigente ya lo usó una planilla, la corrección se rechaza sin guardar", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.editarCategoria.mockRejectedValue(new DomainError("CAT-PRECIO-EN-USO"));
  const datos = new FormData();
  datos.set("nombre", "Técnico senior");
  datos.set("importe", "4200,35");
  datos.set("vigenteDesde", "01/03/2028");
  await expect(guardarEdicion(1, {}, datos)).resolves.toMatchObject({
    error: expect.stringContaining("planilla"),
  });
});

it("UC-10 · ADR 0008: la vigencia llega en ISO desde el selector de fecha y se guarda", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.editarCategoria.mockResolvedValue(undefined);
  const datos = new FormData();
  datos.set("nombre", "Técnico senior");
  datos.set("importe", "4200,35");
  datos.set("vigenteDesde", "2028-03-01");
  await expect(guardarEdicion(1, {}, datos)).resolves.toEqual({ guardada: true });
  expect(mocks.editarCategoria).toHaveBeenCalledWith(actor, {
    categoriaId: 1, nombre: "Técnico senior", importeCentavos: 420035, vigenteDesde: "2028-03-01",
  });
});

function formularioPresentismoCategoria() {
  const datos = new FormData();
  datos.set("forma", "FIJO");
  datos.set("base", "SALARIO_BASICO");
  datos.set("valor", "1000,00");
  datos.set("vigencia", "2027-01");
  datos.set("efecto", "PRORRATEO");
  datos.set("prorrateoPor", "DIAS");
  datos.set("criterio", "CONFIRMADO");
  return datos;
}

it("UC-45 · TK-67: Finanzas guarda el presentismo de la categoría desde su detalle", async () => {
  const actor = unUsuario({ perfil: "FINANZAS" });
  mocks.actual.mockResolvedValue(actor);
  mocks.configurarPresentismo.mockClear();
  await expect(guardarPresentismoCategoria(7, {}, formularioPresentismoCategoria()))
    .resolves.toEqual({ guardado: true });
  expect(mocks.configurarPresentismo).toHaveBeenCalledWith(actor, {
    categoriaId: 7, forma: "FIJO", base: "SALARIO_BASICO",
    tasa: null, montoCentavos: 100_000, vigenteDesde: "2027-01-01",
    efecto: "PRORRATEO", prorrateoPor: "DIAS", criterio: "CONFIRMADO",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/personal/categorias/7");
});

it("UC-45 · RN-AUT-03: sin conceptos:administrar no guarda el presentismo desde Categorías", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  mocks.configurarPresentismo.mockClear();
  await expect(guardarPresentismoCategoria(7, {}, formularioPresentismoCategoria()))
    .resolves.toMatchObject({ error: expect.any(String) });
  expect(mocks.configurarPresentismo).not.toHaveBeenCalled();
});
