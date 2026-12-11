import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearSolicitarVacaciones } from "./SolicitarVacaciones";

const hoy = () => "2026-06-01";
const datos = {
  empleadoId: idDe<"Empleado">(7),
  anioPeriodo: 2025,
  desde: "2026-07-06",
  hasta: "2026-07-10",
  comentario: null,
};

const rrhh = unUsuario({ perfil: "RRHH" });

describe("UC-24 (advertencia de cobertura, RN-VAC-15)", () => {
  it("devuelve la advertencia de cobertura sin bloquear la solicitud", async () => {
    const solicitar = vi.fn();
    const solicitarConCobertura = vi.fn().mockResolvedValue(
      "Cobertura del grupo Gomeros: del 06/07/2026 al 06/07/2026 quedarian 0 de 1 disponibles.");
    const caso = crearSolicitarVacaciones({ solicitar, solicitarConCobertura }, hoy);
    const advertencia = await caso(rrhh, datos);
    expect(advertencia).toContain("Gomeros");
    expect(solicitar).not.toHaveBeenCalled(); // la variante con cobertura lo reemplaza
    expect(solicitarConCobertura).toHaveBeenCalledTimes(1);
  });

  it("sin advertencia devuelve null y la solicitud se guarda por la variante con cobertura", async () => {
    const solicitarConCobertura = vi.fn().mockResolvedValue(null);
    const caso = crearSolicitarVacaciones({ solicitar: vi.fn(), solicitarConCobertura }, hoy);
    await expect(caso(rrhh, datos)).resolves.toBeNull();
    expect(solicitarConCobertura).toHaveBeenCalledTimes(1);
  });

  it("RN-VAC-15: la advertencia no bloquea: los errores de saldo siguen propagando", async () => {
    const solicitarConCobertura = vi.fn().mockRejectedValue(
      Object.assign(new Error("x"), { codigo: "VAC-SALDO-INSUFICIENTE" }));
    const caso = crearSolicitarVacaciones({ solicitar: vi.fn(), solicitarConCobertura }, hoy);
    await expect(caso(rrhh, datos)).rejects.toMatchObject({ codigo: "VAC-SALDO-INSUFICIENTE" });
  });
});
