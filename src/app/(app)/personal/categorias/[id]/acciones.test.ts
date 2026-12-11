import { expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { guardarEdicion, guardarPrecio } from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(), cambiarPrecioCategoria: vi.fn(), editarCategoria: vi.fn(), revalidatePath: vi.fn(),
}));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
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
