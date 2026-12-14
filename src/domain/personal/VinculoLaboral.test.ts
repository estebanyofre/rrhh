import { describe, expect, it } from "vitest";
import {
  antiguedadReconocidaDias,
  diasHabilesRestantes,
  finPeriodoPrueba,
  vencimientoCertificado,
} from "./VinculoLaboral";

describe("TK-77 · RN-LEG-02: el período de prueba base es de 6 meses desde el ingreso", () => {
  it("suma meses calendario con tope de fin de mes", () => {
    expect(finPeriodoPrueba("2026-01-15")).toBe("2026-07-15");
    expect(finPeriodoPrueba("2026-01-31")).toBe("2026-07-31");
    expect(finPeriodoPrueba("2026-03-31", 6)).toBe("2026-09-30");
  });
});

describe("TK-77 · RN-LEG-01: la antigüedad anterior se computa salvo reingreso después de 2 años (art. 18)", () => {
  const cerrados = [{ desde: "2024-02-01", hasta: "2025-01-31" }];

  it("dentro del límite suma los días efectivamente trabajados", () => {
    expect(antiguedadReconocidaDias(cerrados, "2026-06-01")).toBe(366);
  });

  it("exactamente a los 2 años del cese todavía computa", () => {
    expect(antiguedadReconocidaDias(cerrados, "2027-01-31")).toBe(366);
  });

  it("después de los 2 años no computa nada", () => {
    expect(antiguedadReconocidaDias(cerrados, "2027-02-01")).toBe(0);
  });

  it("sin vínculos cerrados no hay antigüedad reconocida", () => {
    expect(antiguedadReconocidaDias([], "2026-06-01")).toBe(0);
  });

  it("suma varios vínculos cerrados si el último cese está dentro del límite", () => {
    expect(antiguedadReconocidaDias([
      { desde: "2020-01-01", hasta: "2020-12-31" },
      { desde: "2022-01-01", hasta: "2022-12-31" },
    ], "2024-06-01")).toBe(366 + 365);
  });
});

describe("TK-77 · RN-LEG-05: los certificados vencen a los 45 días hábiles del egreso (art. 80)", () => {
  it("cuenta lunes a viernes desde el día siguiente", () => {
    // egreso viernes 2026-03-06 → 45 hábiles = viernes 2026-05-08
    expect(vencimientoCertificado("2026-03-06")).toBe("2026-05-08");
  });

  it("los días restantes cuentan hábiles y vencen al pasar el límite", () => {
    const vence = vencimientoCertificado("2026-03-06");
    expect(diasHabilesRestantes("2026-03-06", vence)).toBe(45);
    expect(diasHabilesRestantes("2026-05-08", vence)).toBe(0);
    expect(diasHabilesRestantes("2026-05-11", vence)).toBe(-1);
  });
});
