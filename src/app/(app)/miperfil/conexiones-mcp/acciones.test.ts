import { beforeEach, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { crearConexion, rotarConexion, revocarConexion } from "./acciones";

/**
 * TK-85 · herramientas MCP propias: las acciones crean y rotan claves solo
 * con la sesión web verificada de los claims (sub == actor, nunca del
 * formulario), habilitan únicamente `feriados:administrar` de lectura y
 * quedan detrás de la configuración MCP del transporte.
 */

const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const OTRA_SESION = "99999999-9999-4999-8999-999999999999";

const rrhh = unUsuario({ perfil: "RRHH" });

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  detalle: vi.fn(),
  crearClave: vi.fn(),
  rotarClave: vi.fn(),
  revocar: vi.fn(),
  listarPropias: vi.fn(),
  configuracion: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({
    sesion: { actual: mocks.actual, detalle: mocks.detalle },
    conexionesMcp: {
      configuracion: mocks.configuracion,
      crearClave: mocks.crearClave,
      rotarClave: mocks.rotarClave,
      revocar: mocks.revocar,
      listarPropias: mocks.listarPropias,
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

function formulario(datos: Record<string, string>): FormData {
  const form = new FormData();
  for (const [campo, valor] of Object.entries(datos)) form.set(campo, valor);
  if (!("permisos" in datos)) form.append("permisos", "feriados:administrar");
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(rrhh);
  mocks.configuracion.mockReturnValue({
    urlPublica: "https://mcp.rrhh.local/mcp",
    emisorSupabase: "https://proyecto.supabase.co/auth/v1",
    urlMetadata: "https://mcp.rrhh.local/.well-known/oauth-protected-resource/mcp",
  });
  mocks.detalle.mockResolvedValue({ usuarioId: rrhh.id, sessionId: SESSION_ID, esAal2: true });
  mocks.crearClave.mockResolvedValue({ id: "9", secreto: "secreto-uno" });
  mocks.rotarClave.mockResolvedValue({ id: "9", secreto: "secreto-dos" });
  mocks.revocar.mockResolvedValue(undefined);
});

it("TK-89 · RN-MCP-02: crear usa el session_id verificado y solo permisos operativos actuales del actor", async () => {
  const resultado = await crearConexion({}, formulario({
    nombre: "  Mi asistente  ",
    integracion: "  Claude  ",
    expiraEn: "2027-01-31",
    // Intentos del formulario que la acción nunca debe tomar:
    permisos: "personal:leer",
    escritura: "true",
    sesionWeb: OTRA_SESION,
    session_id: OTRA_SESION,
    sub: "00000000-0000-4000-8000-000000000099",
  }));

  expect(resultado).toEqual({ secreto: "secreto-uno" });
  expect(mocks.crearClave).toHaveBeenCalledWith(rrhh, SESSION_ID, {
    nombre: "Mi asistente",
    integracion: "Claude",
    permisos: ["personal:leer"],
    escritura: false,
    expiraEn: new Date("2027-01-31T23:59:59.999Z"),
  });
});

it("TK-85: sin vencimiento la conexión admite lectura sin vencimiento como alcance inicial", async () => {
  await expect(crearConexion({}, formulario({
    nombre: "Mi asistente", integracion: "Claude", expiraEn: "",
  }))).resolves.toEqual({ secreto: "secreto-uno" });
  expect(mocks.crearClave).toHaveBeenCalledWith(rrhh, SESSION_ID, expect.objectContaining({
    expiraEn: null,
  }));
});

it("TK-89 · RN-MCP-03: escritura sin vencimiento se rechaza antes de persistir", async () => {
  await expect(crearConexion({}, formulario({
    nombre: "Mi asistente", integracion: "Claude", escritura: "si", expiraEn: "",
  }))).resolves.toMatchObject({ error: expect.stringMatching(/vencimiento/i) });
  expect(mocks.crearClave).not.toHaveBeenCalled();
});

it("TK-85: el vencimiento también se acepta ingresado como DD/MM/AAAA según la UI local", async () => {
  await crearConexion({}, formulario({
    nombre: "Mi asistente", integracion: "Claude", expiraEn: "31/01/2027",
  }));
  expect(mocks.crearClave).toHaveBeenCalledWith(rrhh, SESSION_ID, expect.objectContaining({
    expiraEn: new Date("2027-01-31T23:59:59.999Z"),
  }));
});

it("TK-85 · RN-MCP-03: un vencimiento pasado o inexistente se rechaza antes de persistir", async () => {
  await expect(crearConexion({}, formulario({
    nombre: "Mi asistente", integracion: "Claude", expiraEn: "2020-01-01",
  }))).resolves.toMatchObject({ error: expect.stringMatching(/vencimiento/i) });
  await expect(crearConexion({}, formulario({
    nombre: "Mi asistente", integracion: "Claude", expiraEn: "31/02/2027",
  }))).resolves.toMatchObject({ error: expect.stringMatching(/vencimiento/i) });
  expect(mocks.crearClave).not.toHaveBeenCalled();
});

it("TK-89 · RN-MCP-02/03: sin el permiso elegido no emite, pero puede rotar y revocar la propia", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD" }));

  await expect(crearConexion({}, formulario({
    nombre: "X", integracion: "Y",
  }))).resolves.toMatchObject({ error: expect.stringMatching(/permiso/i) });
  await expect(rotarConexion({}, formulario({ conexionId: "9" })))
    .resolves.toEqual({ secreto: "secreto-dos" });
  await expect(revocarConexion({}, formulario({ conexionId: "9" })))
    .resolves.toMatchObject({ revocada: true });

  expect(mocks.crearClave).not.toHaveBeenCalled();
  expect(mocks.rotarClave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ perfil: "JEFE_UNIDAD" }), SESSION_ID, "9");
  expect(mocks.revocar).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ perfil: "JEFE_UNIDAD" }), "9");
  expect(mocks.detalle).toHaveBeenCalledTimes(1);
});

it("TK-85: sin configuración MCP del transporte las acciones no tocan la base", async () => {
  mocks.configuracion.mockReturnValue(null);

  await expect(crearConexion({}, formulario({ nombre: "X", integracion: "Y" })))
    .resolves.toMatchObject({ error: expect.stringMatching(/no están habilitadas/i) });
  await expect(rotarConexion({}, formulario({ conexionId: "9" })))
    .resolves.toMatchObject({ error: expect.stringMatching(/no están habilitadas/i) });
  await expect(revocarConexion({}, formulario({ conexionId: "9" })))
    .resolves.toMatchObject({ error: expect.stringMatching(/no están habilitadas/i) });

  expect(mocks.crearClave).not.toHaveBeenCalled();
  expect(mocks.rotarClave).not.toHaveBeenCalled();
  expect(mocks.revocar).not.toHaveBeenCalled();
});

it("TK-85 · RN-MCP-03: si el sub de los claims no coincide con el actor, no se crea ni se rota aunque el formulario traiga otra sesión", async () => {
  mocks.detalle.mockResolvedValue({
    usuarioId: "00000000-0000-4000-8000-000000000099",
    sessionId: SESSION_ID,
    esAal2: true,
  });

  await expect(crearConexion({}, formulario({
    nombre: "X", integracion: "Y", sesionWeb: OTRA_SESION,
  }))).resolves.toMatchObject({ error: expect.stringMatching(/sesión/i) });
  await expect(rotarConexion({}, formulario({ conexionId: "9", sesionWeb: OTRA_SESION })))
    .resolves.toMatchObject({ error: expect.stringMatching(/sesión/i) });

  expect(mocks.crearClave).not.toHaveBeenCalled();
  expect(mocks.rotarClave).not.toHaveBeenCalled();
});

it("TK-85 · RN-MCP-03: sin session_id UUID en los claims verificados no se crea ni se rota", async () => {
  mocks.detalle.mockResolvedValue({ usuarioId: rrhh.id, sessionId: null, esAal2: true });

  await expect(crearConexion({}, formulario({ nombre: "X", integracion: "Y" })))
    .resolves.toMatchObject({ error: expect.stringMatching(/sesión/i) });
  await expect(rotarConexion({}, formulario({ conexionId: "9" })))
    .resolves.toMatchObject({ error: expect.stringMatching(/sesión/i) });

  expect(mocks.crearClave).not.toHaveBeenCalled();
  expect(mocks.rotarClave).not.toHaveBeenCalled();
});

it("TK-85: rotar toma la sesión de los claims y solo el id de la conexión del formulario", async () => {
  await expect(rotarConexion({}, formulario({
    conexionId: "9", sesionWeb: OTRA_SESION, sub: "00000000-0000-4000-8000-000000000099",
  }))).resolves.toEqual({ secreto: "secreto-dos" });
  expect(mocks.rotarClave).toHaveBeenCalledWith(rrhh, SESSION_ID, "9");
});

it("TK-85: un id de conexión inválido se rechaza antes de persistir", async () => {
  for (const conexionId of ["", "0", "-1", "abc", "1.5"]) {
    await expect(rotarConexion({}, formulario({ conexionId })))
      .resolves.toMatchObject({ error: expect.stringMatching(/conexión/i) });
    await expect(revocarConexion({}, formulario({ conexionId })))
      .resolves.toMatchObject({ error: expect.stringMatching(/conexión/i) });
  }
  expect(mocks.rotarClave).not.toHaveBeenCalled();
  expect(mocks.revocar).not.toHaveBeenCalled();
});

it("TK-85: revocar solo manda el id y revalida la pantalla", async () => {
  await expect(revocarConexion({}, formulario({ conexionId: "9" })))
    .resolves.toMatchObject({ revocada: true });
  expect(mocks.revocar).toHaveBeenCalledWith(rrhh, "9");
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/miperfil/conexiones-mcp");
});

it("TK-85: los errores estables de la base se traducen sin filtrar el secreto", async () => {
  mocks.crearClave.mockRejectedValue(new DomainError("MCP-SESION-NO-VERIFICADA"));
  await expect(crearConexion({}, formulario({ nombre: "X", integracion: "Y" })))
    .resolves.toMatchObject({ error: expect.stringMatching(/verificada/i) });

  mocks.revocar.mockRejectedValue(new DomainError("MCP-CONEXION-YA-REVOCADA"));
  await expect(revocarConexion({}, formulario({ conexionId: "9" })))
    .resolves.toMatchObject({ error: expect.stringMatching(/ya estaba revocada/i) });
});
