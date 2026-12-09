import { expect, it } from "vitest";
import { esTasaRetroactiva } from "./TasaRetroactiva";

it("RN-LIQ-05: una vigencia anterior al último día del último período pagado es retroactiva", () => {
  expect(esTasaRetroactiva("2025-03-01", "2025-03-31")).toBe(true);
  expect(esTasaRetroactiva("2025-02-01", "2025-03-31")).toBe(true);
});

it("RN-LIQ-05: una vigencia igual o posterior al último día pagado no es retroactiva", () => {
  expect(esTasaRetroactiva("2025-03-31", "2025-03-31")).toBe(false);
  expect(esTasaRetroactiva("2025-04-01", "2025-03-31")).toBe(false);
});

it("RN-LIQ-05: sin períodos pagados no hay retroactividad", () => {
  expect(esTasaRetroactiva("2025-01-01", null)).toBe(false);
});

it("RN-LIQ-05: rechaza fechas inválidas antes de compararlas", () => {
  expect(() => esTasaRetroactiva("2025-02-30", null)).toThrow(RangeError);
  expect(() => esTasaRetroactiva("2025-01-01", "2025-13-01")).toThrow(RangeError);
});
