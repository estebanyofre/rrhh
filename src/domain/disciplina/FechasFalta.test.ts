import { expect, it } from "vitest";
import { validarFechasFalta } from "./FechasFalta";

const hoy = "2028-02-29";

it.each([
  ["2028-02-28", "2028-02-27"],
  ["2028-03-01", "2028-03-02"],
  ["2027-02-29", "2027-03-01"],
  ["2028-02-28", "2028-02-30"],
  ["2028-2-28", "2028-02-29"],
])("UC-17 · RN-FAL-01: rechaza el intervalo %s a %s", (desde, hasta) => {
  expect(() => validarFechasFalta(desde, hasta, hoy)).toThrow(
    expect.objectContaining({ codigo: "FAL-FECHAS-INVALIDAS" }),
  );
});

it.each([
  ["2028-02-29", "2028-02-29"],
  ["2028-02-28", "2028-03-02"],
])("UC-17 · RN-FAL-01: admite el intervalo %s a %s cuando ya comenzó", (desde, hasta) => {
  expect(() => validarFechasFalta(desde, hasta, hoy)).not.toThrow();
});
