import { expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { guardarNombreUnidad, guardarUnidad } from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(), registrarUnidad: vi.fn(), renombrarUnidad: vi.fn(), revalidatePath: vi.fn(), redirect: vi.fn(),
}));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, organizacion: mocks }),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

it("UC-05 · RN-ORG-01: editar nombre ignora un código añadido al formulario", async () => {
  const actor = unUsuario();
  mocks.actual.mockResolvedValue(actor);
  const datos = new FormData();
  datos.set("unidad", "1");
  datos.set("nombre", " Operaciones ");
  datos.set("codigo", "NO-CAMBIAR");
  await guardarNombreUnidad({}, datos);
  expect(mocks.renombrarUnidad).toHaveBeenCalledWith(actor, 1, "Operaciones");
  expect(mocks.redirect).toHaveBeenCalledWith("/administracion/unidades?editada=1");
});

it("UC-05 · RN-ORG-01: el formulario guarda el alta y muestra el conflicto en el código", async () => {
  const actor = unUsuario();
  mocks.actual.mockResolvedValue(actor);
  const datos = new FormData();
  datos.set("codigo", "  LOG  ");
  datos.set("nombre", " Logística ");
  mocks.registrarUnidad.mockResolvedValueOnce(1).mockRejectedValueOnce(new DomainError("ORG-CODIGO-DUPLICADO"));

  await expect(guardarUnidad({}, datos)).resolves.toEqual({ creada: true });
  expect(mocks.registrarUnidad).toHaveBeenCalledWith(actor, { codigo: "LOG", nombre: "Logística" });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/administracion/unidades");
  await expect(guardarUnidad({}, datos)).resolves.toMatchObject({
    codigo: "LOG", nombre: "Logística", errorCodigo: expect.stringContaining("Ya existe"),
  });
});
