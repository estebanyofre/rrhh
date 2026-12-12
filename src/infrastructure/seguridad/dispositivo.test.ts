import { describe, expect, it } from "vitest";
import { esCodigoRespaldoValido } from "@/domain/identidad/DobleFactor";
import { generarCodigosRespaldo, generarTokenDispositivo, sha256Hex } from "./dispositivo";

describe("TK-56: hashes y tokens del doble factor", () => {
  it("el hash es el SHA-256 hexadecimal del texto", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("los códigos de respaldo generados cumplen el formato y son diez distintos", () => {
    const codigos = generarCodigosRespaldo();
    expect(codigos).toHaveLength(10);
    expect(new Set(codigos).size).toBe(10);
    for (const codigo of codigos) expect(esCodigoRespaldoValido(codigo)).toBe(true);
  });

  it("el token del dispositivo es aleatorio y su hash no lo contiene", () => {
    const uno = generarTokenDispositivo();
    const otro = generarTokenDispositivo();
    expect(uno.token).not.toBe(otro.token);
    expect(uno.hash).toBe(sha256Hex(uno.token));
    expect(uno.hash).not.toContain(uno.token);
    expect(uno.token.length).toBeGreaterThanOrEqual(43);
  });
});
