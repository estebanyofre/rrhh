import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { emitirClaveMcp, huellaClaveMcp } from "./claveMcp";

it("RN-MCP-03: emite claves independientes con 256 bits y permite conservar solo su huella", () => {
  const primera = emitirClaveMcp();
  const segunda = emitirClaveMcp();

  expect(primera.secreto).not.toBe(segunda.secreto);
  expect(primera.secreto).toMatch(/^rrhh_mcp_[A-Za-z0-9_-]{43}$/);
  expect(Buffer.from(primera.secreto.slice("rrhh_mcp_".length), "base64url")).toHaveLength(32);
  expect(primera.huella).toBe(createHash("sha256").update(primera.secreto).digest("hex"));
  expect(huellaClaveMcp(primera.secreto)).toBe(primera.huella);
});

it("RN-MCP-03: no interpreta tokens OAuth, claves truncadas ni codificaciones alternativas como claves MCP", () => {
  const { secreto } = emitirClaveMcp();
  for (const invalida of [
    "header.payload.signature",
    secreto.slice(0, -1),
    `${secreto}=`,
    ` ${secreto}`,
    `${secreto}\n`,
    `${secreto.slice(0, -1)}B`,
  ]) {
    expect(huellaClaveMcp(invalida)).toBeNull();
  }
});
