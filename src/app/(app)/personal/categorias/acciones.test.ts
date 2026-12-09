import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { guardarCategoria } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), crearCategoria: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

it("UC-10: RRHH envía el primer precio en centavos y actualiza el listado", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  const form = new FormData();
  for (const [clave, valor] of Object.entries({
    codigo: "TEC", nombre: "Técnico", modalidad: "HORARIA", importe: "3500,25", vigenteDesde: "2027-01-01",
  })) form.set(clave, valor);
  await expect(guardarCategoria({}, form)).resolves.toEqual({ creada: true });
  expect(mocks.crearCategoria).toHaveBeenCalledWith(actor, {
    codigo: "TEC", nombre: "Técnico", modalidad: "HORARIA", importeCentavos: 350025, vigenteDesde: "2027-01-01",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/personal/categorias");
});
