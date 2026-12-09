import { expect, it } from "vitest";
import { devolverPlanilla, enviarPlanilla, pagarPlanilla } from "./EstadoPlanilla";

it("RN-LIQ-23: una planilla en borrador sin líneas bloqueadas puede enviarse", () => {
  expect(enviarPlanilla("BORRADOR", 0)).toBe("ENVIADA_A_FINANZAS");
});

it("RN-LIQ-23: no se envía una planilla con líneas bloqueadas", () => {
  expect(() => enviarPlanilla("BORRADOR", 2)).toThrow(expect.objectContaining({ codigo: "LIQ-LINEAS-BLOQUEADAS" }));
});

it("RN-LIQ-24: devolver una planilla enviada exige motivo", () => {
  expect(() => devolverPlanilla("ENVIADA_A_FINANZAS", "  "))
    .toThrow(expect.objectContaining({ codigo: "LIQ-MOTIVO-REQUERIDO" }));
  expect(devolverPlanilla("ENVIADA_A_FINANZAS", "  Revisar horas  "))
    .toEqual({ estado: "BORRADOR", motivo: "Revisar horas" });
});

it("RN-LIQ-25: solo se puede confirmar el pago de una planilla enviada", () => {
  expect(pagarPlanilla("ENVIADA_A_FINANZAS")).toBe("PAGADA");
  expect(() => pagarPlanilla("BORRADOR")).toThrow(expect.objectContaining({ codigo: "LIQ-TRANSICION-INVALIDA" }));
});

it("RN-LIQ-25: una planilla pagada no se envía, devuelve ni vuelve a pagar", () => {
  expect(() => enviarPlanilla("PAGADA", 0)).toThrow(expect.objectContaining({ codigo: "LIQ-TRANSICION-INVALIDA" }));
  expect(() => devolverPlanilla("PAGADA", "Corrección")).toThrow(expect.objectContaining({ codigo: "LIQ-TRANSICION-INVALIDA" }));
  expect(() => pagarPlanilla("PAGADA")).toThrow(expect.objectContaining({ codigo: "LIQ-TRANSICION-INVALIDA" }));
});
