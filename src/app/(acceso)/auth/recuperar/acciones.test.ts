import { beforeEach, describe, expect, it, vi } from "vitest";
import { solicitarRecuperacion } from "./acciones";

const mocks = vi.hoisted(() => ({ solicitarRecuperacion: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ autenticacion: mocks }) }));

beforeEach(() => vi.clearAllMocks());

function datosCon(email: string) {
  const datos = new FormData();
  datos.set("email", email);
  return datos;
}

describe("solicitar recuperación", () => {
  it("UC-59 · RN-AUT-16: con un correo válido responde lo mismo sin revelar si existe", async () => {
    mocks.solicitarRecuperacion.mockResolvedValue(undefined);
    await expect(solicitarRecuperacion({}, datosCon("persona@rrhh.local")))
      .resolves.toMatchObject({ enviada: true });
    expect(mocks.solicitarRecuperacion).toHaveBeenCalledWith("persona@rrhh.local");
  });

  it("UC-59: un correo con formato inválido no consulta al proveedor", async () => {
    await expect(solicitarRecuperacion({}, datosCon("no-es-un-correo")))
      .resolves.toMatchObject({ error: expect.stringContaining("correo") });
    expect(mocks.solicitarRecuperacion).not.toHaveBeenCalled();
  });
});
