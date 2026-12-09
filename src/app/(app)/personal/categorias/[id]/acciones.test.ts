import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { guardarPrecio } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), cambiarPrecioCategoria: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

it("UC-11: RRHH carga un precio desde el detalle y la acción actualiza la línea de tiempo", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  const datos = new FormData();
  datos.set("importe", "4200,35");
  datos.set("mes", "2028-03");
  datos.set("motivo", "Actualización");
  await expect(guardarPrecio(1, {}, datos)).resolves.toEqual({ guardado: true });
  expect(mocks.cambiarPrecioCategoria).toHaveBeenCalledWith(actor, {
    categoriaId: 1, importeCentavos: 420035, vigenteDesde: "2028-03-01", motivo: "Actualización",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/personal/categorias/1");
});
