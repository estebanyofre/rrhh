import { describe, expect, it } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { empresaId } from "@/domain/shared/Ids";
import { autorizarConexionMcp, autorizarGestionConexionMcp, type ConexionMcp } from "./AutorizarConexionMcp";

const ahora = Date.parse("2026-12-13T12:00:00Z");
const rrhh = unUsuario({
  perfil: "RRHH",
  permisos: ["personal:leer", "personal:escribir", "vacaciones:leer"],
});
const identidad = { contexto: rrhh, activo: true, perfilActivo: true };
const conexion: ConexionMcp = {
  usuarioId: rrhh.id,
  empresaId: empresaId(1),
  tipo: "CLAVE",
  permisos: new Set(["personal:leer", "personal:escribir", "disciplina:leer"]),
  escritura: false,
  revocada: false,
  venceEnMs: null,
};

describe("autorizar una llamada MCP", () => {
  it("RN-MCP-01: rechaza el fallback a otra empresa, usuarios y perfiles inactivos y 2FA pendiente", () => {
    for (const identidadInvalida of [
      { ...identidad, contexto: { ...rrhh, empresaId: empresaId(2) } },
      { ...identidad, contexto: { ...rrhh, empresaId: null } },
      { ...identidad, contexto: { ...rrhh, sesionVerificada: false } },
      { ...identidad, contexto: { ...rrhh, esSuperAdmin: true } },
      { ...identidad, contexto: unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" }) },
      { ...identidad, activo: false },
      { ...identidad, perfilActivo: false },
    ]) {
      expect(() => autorizarConexionMcp(conexion, identidadInvalida, "LECTURA", ahora))
        .toThrow(expect.objectContaining({ codigo: "MCP-CONEXION-NO-AUTORIZADA" }));
    }
  });

  it("RN-MCP-01: no reutiliza una conexión revocada o vencida aunque el actor siga activo", () => {
    for (const conexionInvalida of [
      { ...conexion, revocada: true },
      { ...conexion, venceEnMs: ahora },
      { ...conexion, venceEnMs: Number.NaN },
    ]) {
      expect(() => autorizarConexionMcp(conexionInvalida, identidad, "LECTURA", ahora))
        .toThrow(expect.objectContaining({ codigo: "MCP-CONEXION-NO-AUTORIZADA" }));
    }
  });

  it("RN-MCP-02: reduce los permisos sin modificar los del actor ni perder su alcance", () => {
    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", id: rrhh.id, unidades: [7], permisos: ["personal:leer", "vacaciones:leer"] });
    const actor = autorizarConexionMcp(conexion, { ...identidad, contexto: jefe }, "LECTURA", ahora);
    expect([...actor.permisos]).toEqual(["personal:leer"]);
    expect(actor.alcance).toEqual(jefe.alcance);
    expect([...jefe.permisos]).toEqual(["personal:leer", "vacaciones:leer"]);
  });

  it("RN-MCP-02/03: la escritura requiere autorización explícita y una clave personal con vencimiento", () => {
    expect(() => autorizarConexionMcp(conexion, identidad, "ESCRITURA", ahora))
      .toThrow(expect.objectContaining({ codigo: "MCP-ESCRITURA-NO-AUTORIZADA" }));
    const escritura = { ...conexion, escritura: true };
    expect(() => autorizarConexionMcp(escritura, identidad, "ESCRITURA", ahora))
      .toThrow(expect.objectContaining({ codigo: "MCP-CONEXION-NO-AUTORIZADA" }));
    expect(autorizarConexionMcp({ ...escritura, venceEnMs: ahora + 1 }, identidad, "ESCRITURA", ahora).permisos)
      .toContain("personal:escribir");
  });
});

it("RN-MCP-03: una conexión ajena solo la puede administrar ADMIN de esa misma empresa", () => {
  const otroUsuario = "00000000-0000-4000-8000-000000000101";
  const admin = unUsuario({ perfil: "ADMIN", id: otroUsuario });
  expect(() => autorizarGestionConexionMcp(conexion, identidad)).not.toThrow();
  expect(() => autorizarGestionConexionMcp(conexion, { ...identidad, contexto: admin })).not.toThrow();
  for (const contexto of [
    { ...admin, perfil: "RRHH" as const },
    { ...admin, empresaId: empresaId(2) },
    { ...admin, sesionVerificada: false },
  ]) {
    expect(() => autorizarGestionConexionMcp(conexion, { ...identidad, contexto }))
      .toThrow(expect.objectContaining({ codigo: "MCP-CONEXION-NO-AUTORIZADA" }));
  }
});
