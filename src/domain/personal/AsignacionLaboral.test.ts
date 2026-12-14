import { describe, expect, it } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { advertenciaAsignacionLaboral, calcularCierreAsignacionLaboral } from "./AsignacionLaboral";

describe("TK-70 · RN-LAB-02: vigencias laborales sin solape", () => {
  it("la primera asignación no cierra ninguna anterior", () => {
    expect(calcularCierreAsignacionLaboral(null, "2026-01-01")).toEqual({
      cierraHasta: null,
      desde: "2026-01-01",
    });
  });

  it("una nueva asignación cierra la abierta el día previo a su inicio", () => {
    expect(calcularCierreAsignacionLaboral({ vigenteDesde: "2026-01-01" }, "2026-07-01")).toEqual({
      cierraHasta: "2026-06-30",
      desde: "2026-07-01",
    });
  });

  it("un inicio igual o anterior al de la abierta se rechaza por solapada", () => {
    expect(() => calcularCierreAsignacionLaboral({ vigenteDesde: "2026-01-01" }, "2026-01-01"))
      .toThrowError(DomainError);
    try {
      calcularCierreAsignacionLaboral({ vigenteDesde: "2026-01-01" }, "2025-12-31");
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).codigo).toBe("EMP-VIGENCIA-SOLAPADA");
    }
  });
});

describe("TK-70 · RN-LAB-03: sin asignación vigente hay advertencia, no bloqueo", () => {
  it("avisa cuando el legajo no tiene ninguna asignación", () => {
    expect(advertenciaAsignacionLaboral([], "2026-06-01")).toBe("SIN_ASIGNACION_LABORAL");
  });

  it("avisa cuando la única asignación ya cerró antes de la fecha", () => {
    expect(advertenciaAsignacionLaboral(
      [{ vigenteDesde: "2026-01-01", vigenteHasta: "2026-03-31" }], "2026-06-01",
    )).toBe("SIN_ASIGNACION_LABORAL");
  });

  it("no avisa cuando una asignación cubre la fecha", () => {
    expect(advertenciaAsignacionLaboral(
      [{ vigenteDesde: "2026-01-01", vigenteHasta: null }], "2026-06-01",
    )).toBeNull();
  });
});
