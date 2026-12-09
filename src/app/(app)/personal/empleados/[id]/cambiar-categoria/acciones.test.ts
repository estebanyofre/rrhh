import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { guardarCambioCategoria } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), cambiarCategoriaEmpleado: vi.fn(), revalidatePath: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

it("UC-12: RRHH cambia la categoría y vuelve a Historia; sin permiso no hay escritura", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  const datos = new FormData();
  datos.set("categoria", "3");
  datos.set("vigenteDesde", "2028-03-01");
  datos.set("motivo", " Promoción ");
  await guardarCambioCategoria(7, {}, datos);
  expect(mocks.cambiarCategoriaEmpleado).toHaveBeenCalledWith(actor, {
    empleadoId: 7, categoriaId: 3, vigenteDesde: "2028-03-01", motivo: "Promoción",
  });
  expect(mocks.redirect).toHaveBeenCalledWith("/personal/empleados/7?vista=historia");
  mocks.cambiarCategoriaEmpleado.mockClear();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD" }));
  await expect(guardarCambioCategoria(7, {}, datos)).resolves.toHaveProperty("error");
  expect(mocks.cambiarCategoriaEmpleado).not.toHaveBeenCalled();
});
