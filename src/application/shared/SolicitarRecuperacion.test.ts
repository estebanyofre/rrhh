import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearSolicitarRecuperacion } from "./SolicitarRecuperacion";

function preparar(resultado = true) {
  const solicitar = vi.fn(async () => resultado);
  return { solicitar: crearSolicitarRecuperacion({ solicitarRecuperacion: solicitar }), proveedor: solicitar };
}

beforeEach(() => vi.clearAllMocks());

describe("solicitar recuperación por correo", () => {
  it("UC-59: normaliza el correo y pide el restablecimiento al proveedor", async () => {
    const { solicitar, proveedor } = preparar();
    await solicitar("  Persona@RRHH.Local ");
    expect(proveedor).toHaveBeenCalledWith("persona@rrhh.local");
  });

  it("UC-59 · RN-AUT-16: si el proveedor no envía nada, el caso de uso no lo revela (no lanza)", async () => {
    const { solicitar } = preparar(false);
    await expect(solicitar("inexistente@rrhh.local")).resolves.toBeUndefined();
  });

  it("UC-59: sin correo no consulta al proveedor", async () => {
    const { solicitar, proveedor } = preparar();
    await solicitar("   ");
    expect(proveedor).not.toHaveBeenCalled();
  });
});
