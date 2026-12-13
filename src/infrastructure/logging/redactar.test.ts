import { describe, expect, it } from "vitest";
import { redactarEntrada } from "./redactar";

describe("redacción de entradas para logs", () => {
  it("LOG-03: redacta por clave sin distinguir mayúsculas ni tildes, en objetos anidados y arrays", () => {
    const redactado = redactarEntrada({
      password: "secreto-1",
      usuario: {
        Email: "alguien@prueba.local",
        CONTRASEÑA: "secreto-2",
        cuit: "20-12345678-9",
        nombre: "Visible",
      },
      items: [{ dni: "12345678" }, { token: "tok-secreto-valor", cbu: "123" }, { alias: "alias.pago" }],
    }) as Record<string, unknown>;

    const texto = JSON.stringify(redactado);
    expect(texto).not.toContain("secreto-1");
    expect(texto).not.toContain("alguien@prueba.local");
    expect(texto).not.toContain("secreto-2");
    expect(texto).not.toContain("20-12345678-9");
    expect(texto).not.toContain("12345678");
    expect(texto).not.toContain("tok-secreto-valor");
    expect(texto).not.toContain("alias.pago");
    expect(texto).toContain("Visible");
    expect(redactado.password).toBe("[REDACTADO]");
  });

  it("LOG-03: un File se reemplaza por tipo y tamaño, sin nombre ni contenido", () => {
    const archivo = new File(["contenido-secreto"], "documento-secreto.pdf", { type: "application/pdf" });
    const redactado = redactarEntrada({ archivo }) as { archivo: unknown };

    expect(redactado.archivo).toEqual({ tipo: "application/pdf", tamano: "contenido-secreto".length });
    expect(JSON.stringify(redactado)).not.toContain("documento-secreto");
    expect(JSON.stringify(redactado)).not.toContain("contenido-secreto");
  });

  it("LOG-03: un FormData se vuelve un mapa de claves redactadas, nunca el objeto crudo", () => {
    const form = new FormData();
    form.set("email", "alguien@prueba.local");
    form.set("periodoId", "4");
    form.set("motivoConfidencial", "Información privada");
    form.set("adjunto", new File(["x"], "certificado.pdf", { type: "application/pdf" }));

    expect(redactarEntrada(form)).toEqual({
      email: "[REDACTADO]",
      periodoId: "4",
      motivoConfidencial: "[REDACTADO]",
      adjunto: { tipo: "application/pdf", tamano: 1 },
    });
  });

  it("LOG-03: maneja circulares, BigInt, Date, Set y Map sin romper el JSON", () => {
    const circular: Record<string, unknown> = { nombre: "circular" };
    circular.self = circular;
    const redactado = redactarEntrada({
      circular,
      monto: 12345678901234567890n,
      cuando: new Date("2027-03-01T00:00:00.000Z"),
      conjunto: new Set([1, 2]),
      mapa: new Map([["uno", 1]]),
    }) as Record<string, unknown>;

    expect(() => JSON.stringify(redactado)).not.toThrow();
    expect((redactado.circular as Record<string, unknown>).self).toBe("[circular]");
    expect(String(redactado.monto)).toContain("12345678901234567890");
    expect(redactado.cuando).toBe("2027-03-01T00:00:00.000Z");
    expect(redactado.conjunto).toEqual([1, 2]);
    expect(redactado.mapa).toEqual({ uno: 1 });
  });

  it("LOG-03: trunca textos largos con su largo real, arrays grandes y profundidad excesiva", () => {
    const profundo = { a: { b: { c: { d: { e: { f: { g: "hondo" } } } } } } };
    const redactado = redactarEntrada({
      nota: "x".repeat(250),
      lista: Array.from({ length: 30 }, (_, i) => i),
      profundo,
    }) as { nota: string; lista: unknown[]; profundo: unknown };

    expect(redactado.nota.length).toBeLessThan(250);
    expect(redactado.nota).toContain("250");
    expect(redactado.lista).toHaveLength(21);
    expect(JSON.stringify(redactado.profundo)).toContain("profundidad");
  });

  it("LOG-03: el tamaño serializado total queda acotado aunque la entrada sea enorme", () => {
    const entrada: Record<string, string> = {};
    for (let i = 0; i < 80; i++) entrada[`campo${i}`] = "y".repeat(200);

    expect(JSON.stringify(redactarEntrada(entrada)).length).toBeLessThanOrEqual(8192);
  });
});
