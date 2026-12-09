import { expect, it } from "vitest";
import {
  puedeCancelarSolicitudPropia,
  saldoDisponible,
  seSolapan,
} from "./ResolverSolicitudVacaciones";

it("RN-VAC-08: el saldo disponible descuenta las solicitudes ya aprobadas", () => {
  expect(saldoDisponible(21, 4)).toBe(17);
  expect(saldoDisponible(21, 21)).toBe(0);
  expect(saldoDisponible(21, 25)).toBe(0);
});

it("RN-VAC-09: dos rangos se solapan si comparten al menos un día", () => {
  const base = { desde: "2027-01-04", hasta: "2027-01-08" };
  expect(seSolapan(base, { desde: "2027-01-08", hasta: "2027-01-10" })).toBe(true);
  expect(seSolapan(base, { desde: "2027-01-01", hasta: "2027-01-04" })).toBe(true);
  expect(seSolapan(base, { desde: "2027-01-03", hasta: "2027-01-09" })).toBe(true);
  expect(seSolapan(base, { desde: "2027-01-09", hasta: "2027-01-12" })).toBe(false);
  expect(seSolapan(base, { desde: "2026-12-28", hasta: "2027-01-03" })).toBe(false);
});

it("RN-VAC-11: el empleado cancela su solicitud aprobada solo antes del inicio", () => {
  expect(puedeCancelarSolicitudPropia("APROBADA", "2027-01-03", "2027-01-04")).toBe(true);
  expect(puedeCancelarSolicitudPropia("APROBADA", "2027-01-04", "2027-01-04")).toBe(false);
  expect(puedeCancelarSolicitudPropia("APROBADA", "2027-01-10", "2027-01-04")).toBe(false);
  expect(puedeCancelarSolicitudPropia("SOLICITADA", "2027-01-10", "2027-01-04")).toBe(true);
  expect(puedeCancelarSolicitudPropia("RECHAZADA", "2026-12-01", "2027-01-04")).toBe(false);
  expect(puedeCancelarSolicitudPropia("CANCELADA", "2026-12-01", "2027-01-04")).toBe(false);
});
