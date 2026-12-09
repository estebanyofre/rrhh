import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { guardarCambioUnidad } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), cambiarUnidadEmpleado: vi.fn(), revalidatePath: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

it("UC-09: RRHH guarda el cambio y vuelve al historial; un jefe sin permiso no puede enviarlo", async () => {
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  const datos = new FormData();
  datos.set("unidad", "3");
  datos.set("vigenteDesde", "2026-12-07");
  datos.set("motivo", " Traslado ");
  await guardarCambioUnidad(7, {}, datos);
  expect(mocks.cambiarUnidadEmpleado).toHaveBeenCalledWith(rrhh, {
    empleadoId: 7, unidadId: 3, vigenteDesde: "2026-12-07", motivo: "Traslado",
  });
  expect(mocks.redirect).toHaveBeenCalledWith("/personal/empleados/7?vista=historia");
  mocks.cambiarUnidadEmpleado.mockClear();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD", unidades: [3] }));
  await expect(guardarCambioUnidad(7, {}, datos)).resolves.toHaveProperty("error");
  expect(mocks.cambiarUnidadEmpleado).not.toHaveBeenCalled();
});
