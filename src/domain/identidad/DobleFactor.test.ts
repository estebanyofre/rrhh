import { describe, expect, it } from "vitest";
import {
  CANTIDAD_CODIGOS_RESPALDO,
  DURACION_DISPOSITIVO_DIAS,
  dispositivoEstaVigente,
  esCodigoDeAppValido,
  esCodigoRespaldoValido,
  estadoSesionDobleFactor,
  normalizarCodigoRespaldo,
  sesionEstaVerificada,
  vencimientoDispositivo,
} from "./DobleFactor";

describe("RN-AUT-17: el doble factor es opcional", () => {
  it("sin factor activo la sesión no queda pendiente", () => {
    expect(estadoSesionDobleFactor({ tieneDobleFactor: false, esAal2: false, sesionRegistrada: false }))
      .toBe("verificada");
    expect(sesionEstaVerificada({ tieneDobleFactor: false, esAal2: false, sesionRegistrada: false })).toBe(true);
  });
});

describe("RN-AUT-22: cuándo una sesión está verificada", () => {
  it("con factor y sin ninguna verificación queda pendiente", () => {
    expect(estadoSesionDobleFactor({ tieneDobleFactor: true, esAal2: false, sesionRegistrada: false }))
      .toBe("pendiente-2fa");
  });

  it("el código de la app (aal2) verifica la sesión", () => {
    expect(sesionEstaVerificada({ tieneDobleFactor: true, esAal2: true, sesionRegistrada: false })).toBe(true);
  });

  it("una sesión registrada por dispositivo o respaldo verifica sin aal2", () => {
    expect(sesionEstaVerificada({ tieneDobleFactor: true, esAal2: false, sesionRegistrada: true })).toBe(true);
  });
});

describe("RN-AUT-18: códigos de respaldo", () => {
  it("son 10 y se normalizan sin guiones, espacios ni distinción de mayúsculas", () => {
    expect(CANTIDAD_CODIGOS_RESPALDO).toBe(10);
    expect(normalizarCodigoRespaldo(" abcd-1234-EFGH ")).toBe("ABCD1234EFGH");
    expect(esCodigoRespaldoValido("abcd-1234-EFGH")).toBe(true);
    expect(esCodigoRespaldoValido("ABCD1234EFGH")).toBe(true);
  });

  it("un formato distinto de doce letras o dígitos no es un código de respaldo", () => {
    expect(esCodigoRespaldoValido("ABCD-1234")).toBe(false);
    expect(esCodigoRespaldoValido("ABCD-1234-EFGH-IJKL")).toBe(false);
    expect(esCodigoRespaldoValido("ABCD-1234-EFG!")).toBe(false);
    expect(esCodigoRespaldoValido("")).toBe(false);
  });

  it("el código de la app son seis dígitos, con espacios tolerados", () => {
    expect(esCodigoDeAppValido("123456")).toBe(true);
    expect(esCodigoDeAppValido(" 123 456 ")).toBe(true);
    expect(esCodigoDeAppValido("12345")).toBe(false);
    expect(esCodigoDeAppValido("12345a")).toBe(false);
  });
});

describe("RN-AUT-19: el dispositivo recordado vence a los 30 días", () => {
  const creado = new Date("2026-01-01T12:00:00.000Z");

  it("el vencimiento es treinta días después de recordar", () => {
    expect(DURACION_DISPOSITIVO_DIAS).toBe(30);
    expect(vencimientoDispositivo(creado).toISOString()).toBe("2026-01-31T12:00:00.000Z");
  });

  it("un dispositivo no revocado y no vencido está vigente", () => {
    const expiraEn = vencimientoDispositivo(creado);
    expect(dispositivoEstaVigente({ expiraEn, revocadoEn: null }, new Date("2026-01-20T00:00:00.000Z"))).toBe(true);
  });

  it("vencido o revocado ya no está vigente", () => {
    const expiraEn = vencimientoDispositivo(creado);
    expect(dispositivoEstaVigente({ expiraEn, revocadoEn: null }, new Date("2026-02-01T00:00:00.000Z"))).toBe(false);
    expect(dispositivoEstaVigente(
      { expiraEn, revocadoEn: new Date("2026-01-10T00:00:00.000Z") },
      new Date("2026-01-20T00:00:00.000Z"),
    )).toBe(false);
  });
});
