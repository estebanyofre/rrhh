import { expect, it, vi } from "vitest";
import { emitirClaveMcp } from "./claveMcp";
import { crearAutenticarPeticionMcp } from "./autenticarPeticionMcp";
import { unUsuario } from "@/testing/usuario";
import { empresaId } from "@/domain/shared/Ids";

const actor = unUsuario({ perfil: "RRHH" });
const identidad = { contexto: actor, activo: true, perfilActivo: true };

function preparar() {
  const conexion = {
    id: "5",
    evidenciaTeniaFactor: false,
    usuarioId: actor.id,
    empresaId: empresaId(1),
    tipo: "CLAVE" as const,
    permisos: new Set(["personal:leer"] as const),
    escritura: false,
    revocada: false,
    venceEnMs: null,
  };
  const credencialOAuth = { usuarioId: actor.id, clientId: "cliente", sessionId: "00000000-0000-4000-8000-000000000111" };
  const verificar = vi.fn().mockResolvedValue(credencialOAuth);
  const buscarClave = vi.fn().mockResolvedValue(conexion);
  const buscarOAuth = vi.fn().mockResolvedValue({ ...conexion, tipo: "OAUTH" });
  const cargarIdentidad = vi.fn().mockResolvedValue(identidad);
  const autenticar = crearAutenticarPeticionMcp({ verificar, buscarClave, buscarOAuth, cargarIdentidad });
  return { autenticar, verificar, buscarClave, buscarOAuth, cargarIdentidad, credencialOAuth };
}

it("RN-MCP-01/03: busca la clave por huella y devuelve permisos acotados", async () => {
  const { autenticar, verificar, buscarClave, cargarIdentidad } = preparar();
  const clave = emitirClaveMcp();
  const resultado = await autenticar(`Bearer ${clave.secreto}`, "LECTURA");
  expect(buscarClave).toHaveBeenCalledExactlyOnceWith(clave.huella);
  expect(verificar).not.toHaveBeenCalled();
  expect(cargarIdentidad).toHaveBeenCalledExactlyOnceWith(actor.id, empresaId(1));
  expect(resultado?.actor.permisos).toEqual(new Set(["personal:leer"]));
});

it("RN-MCP-01: consulta la conexión OAuth con claims verificados y corta si deja de estar disponible", async () => {
  const { autenticar, verificar, buscarOAuth, credencialOAuth } = preparar();
  buscarOAuth.mockResolvedValueOnce(null);
  await expect(autenticar("Bearer jwt.prueba.firma", "LECTURA")).resolves.toBeNull();
  expect(buscarOAuth).toHaveBeenCalledExactlyOnceWith(credencialOAuth);
  verificar.mockResolvedValueOnce(null);
  await expect(autenticar("Bearer jwt.invalido.firma", "LECTURA")).resolves.toBeNull();
  expect(buscarOAuth).toHaveBeenCalledTimes(1);
});

it("RN-MCP-01: no autentica otra empresa ni credenciales ambiguas", async () => {
  const { autenticar, verificar, cargarIdentidad } = preparar();
  await expect(autenticar("Bearer primer.token.jwt, Bearer segundo.token.jwt", "LECTURA")).resolves.toBeNull();
  expect(verificar).not.toHaveBeenCalled();
  cargarIdentidad.mockResolvedValueOnce({ ...identidad, contexto: { ...actor, empresaId: empresaId(2) } });
  await expect(autenticar("Bearer jwt.prueba.firma", "LECTURA")).resolves.toBeNull();
});

it("RN-MCP-01: enrolar doble factor invalida evidencia emitida sin ese factor", async () => {
  const { autenticar, cargarIdentidad } = preparar();
  cargarIdentidad.mockResolvedValueOnce({
    ...identidad,
    contexto: { ...actor, tieneDobleFactor: true, sesionVerificada: false },
  });
  await expect(autenticar("Bearer jwt.prueba.firma", "LECTURA")).resolves.toBeNull();
});
