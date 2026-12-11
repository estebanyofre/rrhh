import { describe, expect, it } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import {
  pendienteDevolver,
  proximaRenovacionResultante,
  sumarMeses,
  validarLineaEntrega,
} from "./Entregas";

describe("RN-EQU-08: la renovación se calcula en meses calendario", () => {
  it("suma meses desde la entrega inicial", () => {
    expect(sumarMeses("2026-03-10", 3)).toBe("2026-06-10");
  });

  it("usa el último día válido del mes destino cuando no existe el día original", () => {
    expect(sumarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(sumarMeses("2024-01-31", 1)).toBe("2024-02-29");
    expect(sumarMeses("2026-03-31", 1)).toBe("2026-04-30");
  });

  it("sin plazo configurado no hay próxima renovación", () => {
    expect(proximaRenovacionResultante({
      tipo: "INICIAL", fechaEntrega: "2026-03-10", renovacionMeses: null,
      reiniciaPlazo: false, proximaAnterior: null,
    })).toBeNull();
  });
});

describe("RN-EQU-09: el reemplazo anticipado mantiene la fecha por defecto", () => {
  it("conserva la fecha original si no se reinicia el plazo", () => {
    expect(proximaRenovacionResultante({
      tipo: "REEMPLAZO_ANTICIPADO", fechaEntrega: "2026-04-20", renovacionMeses: 3,
      reiniciaPlazo: false, proximaAnterior: "2026-06-10",
    })).toBe("2026-06-10");
  });

  it("reinicia el plazo desde la fecha efectiva cuando se activa", () => {
    expect(proximaRenovacionResultante({
      tipo: "REEMPLAZO_ANTICIPADO", fechaEntrega: "2026-04-20", renovacionMeses: 3,
      reiniciaPlazo: true, proximaAnterior: "2026-06-10",
    })).toBe("2026-07-20");
  });

  it("la renovación programada calcula desde su propia entrega", () => {
    expect(proximaRenovacionResultante({
      tipo: "RENOVACION_PROGRAMADA", fechaEntrega: "2026-06-10", renovacionMeses: 3,
      reiniciaPlazo: false, proximaAnterior: "2026-06-10",
    })).toBe("2026-09-10");
  });
});

describe("RN-EQU-05: la devolución parcial descuenta el pendiente", () => {
  it("resta lo devuelto (apto, dañado o pérdida) de lo entregado", () => {
    expect(pendienteDevolver(2, [1])).toBe(1);
    expect(pendienteDevolver(2, [1, 1])).toBe(0);
    expect(pendienteDevolver(1, [])).toBe(1);
  });
});

describe("RN-EQU-02: cantidades y motivo del reemplazo", () => {
  it("rechaza cantidades no positivas", () => {
    expect(() => validarLineaEntrega({ cantidad: 0, tipo: "INICIAL" })).toThrowError(
      expect.objectContaining({ codigo: "EQU-CANTIDAD-INVALIDA" }) as never,
    );
  });

  it("exige motivo en el reemplazo anticipado", () => {
    expect(() => validarLineaEntrega({ cantidad: 1, tipo: "REEMPLAZO_ANTICIPADO" })).toThrowError(DomainError);
    expect(() => validarLineaEntrega({ cantidad: 1, tipo: "REEMPLAZO_ANTICIPADO", motivo: "rotura" })).not.toThrow();
  });
});
