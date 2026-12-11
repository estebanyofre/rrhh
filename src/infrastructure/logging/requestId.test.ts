import { describe, expect, it } from "vitest";
import { esRequestIdValido, requestIdDeEncabezados, requestIdDesdeRegistro } from "./requestId";

describe("requestId de la petición", () => {
  it("conserva un UUID válido y genera uno nuevo si falta o es inválido", () => {
    const valido = "9c1e5f6a-1234-4abc-8def-0123456789ab";
    expect(esRequestIdValido(valido)).toBe(true);
    expect(esRequestIdValido("no-es-un-uuid")).toBe(false);
    expect(esRequestIdValido(null)).toBe(false);

    const headers = (valor: string | null) => ({ get: () => valor });
    expect(requestIdDeEncabezados(headers(valido))).toBe(valido);
    const generado = requestIdDeEncabezados(headers("con espacios y secreto"));
    expect(esRequestIdValido(generado)).toBe(true);
    expect(generado).not.toContain("secreto");
    expect(esRequestIdValido(requestIdDeEncabezados(headers(null)))).toBe(true);
  });

  it("lee el header desde un registro plano sin distinguir mayúsculas", () => {
    const valido = "9c1e5f6a-1234-4abc-8def-0123456789ab";
    expect(requestIdDesdeRegistro({ "X-Request-Id": valido })).toBe(valido);
    expect(esRequestIdValido(requestIdDesdeRegistro({ "x-request-id": ["otro"] }))).toBe(true);
    expect(esRequestIdValido(requestIdDesdeRegistro({}))).toBe(true);
  });
});
