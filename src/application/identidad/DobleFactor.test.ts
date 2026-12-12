import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuidDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import type { DobleFactor } from "../shared/DobleFactor";
import type { ContextoUsuario } from "../shared/ContextoUsuario";
import {
  crearConfirmarActivacionDobleFactor,
  crearConsultarSeguridadPropia,
  crearDesactivarDobleFactor,
  crearIniciarActivacionDobleFactor,
  crearRegenerarCodigosRespaldo,
  crearRestablecerDobleFactorEmpresa,
  crearRestablecerDobleFactorPlataforma,
  crearRevocarDatosAlCambiarClave,
  crearRevocarDispositivoRecordado,
  crearUsarCodigoRespaldo,
  crearVerificarCodigoAlIniciarSesion,
  type GeneradorCodigosRespaldo,
  type GeneradorDispositivos,
  type RegistroDobleFactor,
} from "./DobleFactor";

const objetivoId = uuidDe<"Usuario">("00000000-0000-4000-8000-000000000105");
const sesionId = "22222222-2222-4222-8222-222222222222";
const CODIGOS = [
  "AAAA-0000-AAAA", "BBBB-1111-BBBB", "CCCC-2222-CCCC", "DDDD-3333-DDDD", "EEEE-4444-EEEE",
  "FFFF-5555-FFFF", "GGGG-6666-GGGG", "HHHH-7777-HHHH", "IIII-8888-IIII", "JJJJ-9999-JJJJ",
] as const;

function dobleFactorFalso(): DobleFactor {
  return {
    enrolar: vi.fn(async () => ({ factorId: "factor-1", codigoQr: "data:,qr", secreto: "SECRETO", uri: "otpauth://x" })),
    verificar: vi.fn(async () => true),
    listarFactores: vi.fn(async () => [{ id: "factor-1", verificado: true, tipo: "totp" }]),
    desenrolar: vi.fn(async () => true),
    eliminarFactoresDeUsuario: vi.fn(async () => true),
    detalleSesion: vi.fn(async () => null),
  };
}

function registroFalso(): RegistroDobleFactor {
  return {
    reemplazarCodigos: vi.fn(async () => undefined),
    consumirCodigo: vi.fn(async () => true),
    registrarDispositivo: vi.fn(async () => undefined),
    validarDispositivo: vi.fn(async () => true),
    registrarSesionVerificada: vi.fn(async () => undefined),
    listarDispositivos: vi.fn(async () => [
      { id: 7, nombre: "Chrome · Linux", creadoEn: "2026-01-01T00:00:00.000Z", expiraEn: "2026-01-31T00:00:00.000Z", ultimoUso: "2026-01-02T00:00:00.000Z" },
    ]),
    revocarDispositivo: vi.fn(async () => undefined),
    revocarDatosPropios: vi.fn(async () => undefined),
    revocarDispositivosYSesionesPropios: vi.fn(async () => undefined),
    puedeRestablecer: vi.fn(async () => true),
    puedeRestablecerPlataforma: vi.fn(async () => true),
    revocarDatosDe: vi.fn(async () => undefined),
  };
}

const generadorCodigos: GeneradorCodigosRespaldo = { generar: () => [...CODIGOS] };
const generadorDispositivos: GeneradorDispositivos = { nuevo: () => ({ token: "token-plano", hash: "hash-token" }) };

function pendiente(extra: Partial<ContextoUsuario> = {}): ContextoUsuario {
  return { ...unUsuario({ tieneDobleFactor: true, sesionVerificada: false }), ...extra };
}

function detalleDe(actor: ContextoUsuario) {
  return { usuarioId: actor.id, sessionId: sesionId, esAal2: false };
}

beforeEach(() => vi.clearAllMocks());

describe("UC-65: activar el doble factor", () => {
  it("sin factor activo inicia la inscripción y devuelve QR y secreto", async () => {
    const dobleFactor = dobleFactorFalso();
    const actor = unUsuario();
    await expect(crearIniciarActivacionDobleFactor(dobleFactor)(actor))
      .resolves.toMatchObject({ factorId: "factor-1", secreto: "SECRETO" });
    expect(dobleFactor.enrolar).toHaveBeenCalledOnce();
  });

  it("RN-AUT-17: quien ya lo tiene activo no vuelve a enrolarse", async () => {
    const dobleFactor = dobleFactorFalso();
    const actor = unUsuario({ tieneDobleFactor: true });
    await expect(crearIniciarActivacionDobleFactor(dobleFactor)(actor))
      .rejects.toMatchObject({ codigo: "AUT-YA-ACTIVO" });
    expect(dobleFactor.enrolar).not.toHaveBeenCalled();
  });

  it("confirmar con el primer código guarda los 10 de respaldo y los devuelve una vez", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = unUsuario();
    const resultado = await crearConfirmarActivacionDobleFactor(dobleFactor, registro, generadorCodigos)(
      actor, "factor-1", "123456",
    );
    expect(resultado.codigosRespaldo).toEqual([...CODIGOS]);
    expect(registro.reemplazarCodigos).toHaveBeenCalledWith(actor.id, [...CODIGOS]);
  });

  it("RN-AUT-18: un código incorrecto no activa ni guarda respaldos", async () => {
    const dobleFactor = dobleFactorFalso();
    vi.mocked(dobleFactor.verificar).mockResolvedValue(false);
    const registro = registroFalso();
    await expect(crearConfirmarActivacionDobleFactor(dobleFactor, registro, generadorCodigos)(
      unUsuario(), "factor-1", "000000",
    )).rejects.toMatchObject({ codigo: "DFA-CODIGO-INVALIDO" });
    expect(registro.reemplazarCodigos).not.toHaveBeenCalled();
  });

  it("un código con formato inválido ni siquiera se verifica", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    await expect(crearConfirmarActivacionDobleFactor(dobleFactor, registro, generadorCodigos)(
      unUsuario(), "factor-1", "12 3",
    )).rejects.toMatchObject({ codigo: "DFA-CODIGO-INVALIDO" });
    expect(dobleFactor.verificar).not.toHaveBeenCalled();
  });
});

describe("UC-66: verificar el código al iniciar sesión", () => {
  it("con el código correcto la sesión queda verificada, sin pedir respaldo", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = pendiente();
    vi.mocked(dobleFactor.detalleSesion).mockResolvedValue(detalleDe(actor));
    await expect(crearVerificarCodigoAlIniciarSesion(dobleFactor, registro, generadorDispositivos)(
      actor, "123456", { recordar: false, nombreDispositivo: "Chrome" },
    )).resolves.toEqual({});
    expect(registro.consumirCodigo).not.toHaveBeenCalled();
    expect(registro.registrarDispositivo).not.toHaveBeenCalled();
  });

  it("RN-AUT-19: al recordar, devuelve el token una vez y guarda solo su hash", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = pendiente();
    vi.mocked(dobleFactor.detalleSesion).mockResolvedValue(detalleDe(actor));
    await expect(crearVerificarCodigoAlIniciarSesion(dobleFactor, registro, generadorDispositivos)(
      actor, "123456", { recordar: true, nombreDispositivo: "Chrome · Linux" },
    )).resolves.toEqual({ tokenDispositivo: "token-plano" });
    expect(registro.registrarDispositivo).toHaveBeenCalledWith(actor.id, "hash-token", "Chrome · Linux");
  });

  it("un código incorrecto se rechaza", async () => {
    const dobleFactor = dobleFactorFalso();
    vi.mocked(dobleFactor.verificar).mockResolvedValue(false);
    const registro = registroFalso();
    const actor = pendiente();
    vi.mocked(dobleFactor.detalleSesion).mockResolvedValue(detalleDe(actor));
    await expect(crearVerificarCodigoAlIniciarSesion(dobleFactor, registro, generadorDispositivos)(
      actor, "000000", { recordar: false, nombreDispositivo: "Chrome" },
    )).rejects.toMatchObject({ codigo: "DFA-CODIGO-INVALIDO" });
  });

  it("RN-AUT-04: la sesión de otra persona no verifica este contexto", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = pendiente();
    vi.mocked(dobleFactor.detalleSesion).mockResolvedValue({
      usuarioId: objetivoId, sessionId: sesionId, esAal2: false,
    });
    await expect(crearVerificarCodigoAlIniciarSesion(dobleFactor, registro, generadorDispositivos)(
      actor, "123456", { recordar: false, nombreDispositivo: "Chrome" },
    )).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(dobleFactor.verificar).not.toHaveBeenCalled();
  });
});

describe("UC-67: usar un código de respaldo", () => {
  it("consume el código normalizado contra esta sesión, una sola vez", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = pendiente();
    vi.mocked(dobleFactor.detalleSesion).mockResolvedValue(detalleDe(actor));
    await expect(crearUsarCodigoRespaldo(dobleFactor, registro, generadorDispositivos)(
      actor, "abcd-1234-efgh", { recordar: false, nombreDispositivo: "Chrome" },
    )).resolves.toEqual({});
    expect(registro.consumirCodigo).toHaveBeenCalledWith(actor.id, "ABCD1234EFGH", sesionId);
  });

  it("RN-AUT-18: un código ya usado se rechaza", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    vi.mocked(registro.consumirCodigo).mockResolvedValue(false);
    const actor = pendiente();
    vi.mocked(dobleFactor.detalleSesion).mockResolvedValue(detalleDe(actor));
    await expect(crearUsarCodigoRespaldo(dobleFactor, registro, generadorDispositivos)(
      actor, "ABCD-1234-EFGH", { recordar: false, nombreDispositivo: "Chrome" },
    )).rejects.toMatchObject({ codigo: "DFA-CODIGO-INVALIDO" });
  });

  it("recordar el dispositivo también funciona tras el respaldo", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = pendiente();
    vi.mocked(dobleFactor.detalleSesion).mockResolvedValue(detalleDe(actor));
    await expect(crearUsarCodigoRespaldo(dobleFactor, registro, generadorDispositivos)(
      actor, "ABCD-1234-EFGH", { recordar: true, nombreDispositivo: "Chrome" },
    )).resolves.toEqual({ tokenDispositivo: "token-plano" });
    expect(registro.registrarDispositivo).toHaveBeenCalledOnce();
  });
});

describe("UC-68 y UC-69: respaldos y dispositivos propios", () => {
  it("RN-AUT-18: regenerar reemplaza los códigos, una sola vez visibles", async () => {
    const registro = registroFalso();
    const actor = unUsuario({ tieneDobleFactor: true });
    await expect(crearRegenerarCodigosRespaldo(registro, generadorCodigos)(actor))
      .resolves.toEqual({ codigosRespaldo: [...CODIGOS] });
    expect(registro.reemplazarCodigos).toHaveBeenCalledWith(actor.id, [...CODIGOS]);
  });

  it("RN-AUT-22: con la sesión pendiente no se regeneran códigos", async () => {
    const registro = registroFalso();
    await expect(crearRegenerarCodigosRespaldo(registro, generadorCodigos)(pendiente()))
      .rejects.toMatchObject({ codigo: "AUT-SESION-PENDIENTE" });
    expect(registro.reemplazarCodigos).not.toHaveBeenCalled();
  });

  it("UC-69: la consulta de seguridad trae estado y dispositivos propios", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = unUsuario({ tieneDobleFactor: true });
    await expect(crearConsultarSeguridadPropia(dobleFactor, registro)(actor)).resolves.toEqual({
      tieneDobleFactor: true,
      factorVerificadoId: "factor-1",
      dispositivos: [
        { id: 7, nombre: "Chrome · Linux", creadoEn: "2026-01-01T00:00:00.000Z", expiraEn: "2026-01-31T00:00:00.000Z", ultimoUso: "2026-01-02T00:00:00.000Z" },
      ],
    });
  });

  it("UC-69: revocar un dispositivo propio exige sesión verificada", async () => {
    const registro = registroFalso();
    const actor = unUsuario({ tieneDobleFactor: true });
    await crearRevocarDispositivoRecordado(registro)(actor, 7);
    expect(registro.revocarDispositivo).toHaveBeenCalledWith(actor.id, 7);
    await expect(crearRevocarDispositivoRecordado(registro)(pendiente(), 7))
      .rejects.toMatchObject({ codigo: "AUT-SESION-PENDIENTE" });
  });
});

describe("UC-70: desactivar el doble factor", () => {
  it("RN-AUT-20/21: desenrola el factor y revoca respaldos, dispositivos y sesiones", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = unUsuario({ tieneDobleFactor: true });
    await crearDesactivarDobleFactor(dobleFactor, registro)(actor);
    expect(dobleFactor.desenrolar).toHaveBeenCalledWith("factor-1");
    expect(registro.revocarDatosPropios).toHaveBeenCalledWith(actor.id);
  });

  it("RN-AUT-20: una sesión pendiente no puede desactivarlo", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    await expect(crearDesactivarDobleFactor(dobleFactor, registro)(pendiente()))
      .rejects.toMatchObject({ codigo: "AUT-SESION-PENDIENTE" });
    expect(dobleFactor.desenrolar).not.toHaveBeenCalled();
    expect(registro.revocarDatosPropios).not.toHaveBeenCalled();
  });
});

describe("UC-71: restablecer desde la empresa", () => {
  it("RRHH restablece: quita factores, revoca datos y deja auditoría en la base", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = unUsuario({ perfil: "RRHH" });
    await crearRestablecerDobleFactorEmpresa(dobleFactor, registro)(actor, objetivoId);
    expect(dobleFactor.eliminarFactoresDeUsuario).toHaveBeenCalledWith(objetivoId);
    expect(registro.revocarDatosDe).toHaveBeenCalledWith(actor, objetivoId, "empresa");
  });

  it("RN-AUT-03: sin el permiso no toca nada", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = unUsuario({ perfil: "EMPLEADO" });
    await expect(crearRestablecerDobleFactorEmpresa(dobleFactor, registro)(actor, objetivoId))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(dobleFactor.eliminarFactoresDeUsuario).not.toHaveBeenCalled();
  });

  it("RN-AUT-04: quien no es miembro de la empresa activa se rechaza antes de borrar factores", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    vi.mocked(registro.puedeRestablecer).mockResolvedValue(false);
    const actor = unUsuario({ perfil: "ADMIN" });
    await expect(crearRestablecerDobleFactorEmpresa(dobleFactor, registro)(actor, objetivoId))
      .rejects.toMatchObject({ codigo: "USR-NO-MIEMBRO" });
    expect(dobleFactor.eliminarFactoresDeUsuario).not.toHaveBeenCalled();
  });
});

describe("UC-72: restablecer como super admin", () => {
  it("el super admin restablece a cualquier usuario con membresía", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    const actor = unUsuario({ esSuperAdmin: true });
    await crearRestablecerDobleFactorPlataforma(dobleFactor, registro)(actor, objetivoId);
    expect(dobleFactor.eliminarFactoresDeUsuario).toHaveBeenCalledWith(objetivoId);
    expect(registro.revocarDatosDe).toHaveBeenCalledWith(actor, objetivoId, "plataforma");
  });

  it("un ADMIN de empresa no usa la vía de plataforma", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    await expect(crearRestablecerDobleFactorPlataforma(dobleFactor, registro)(
      unUsuario({ perfil: "ADMIN" }), objetivoId,
    )).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(dobleFactor.eliminarFactoresDeUsuario).not.toHaveBeenCalled();
  });

  it("RN-AUT-11: sobre otra cuenta de super admin no hay restablecimiento", async () => {
    const dobleFactor = dobleFactorFalso();
    const registro = registroFalso();
    vi.mocked(registro.puedeRestablecerPlataforma).mockResolvedValue(false);
    const actor = unUsuario({ esSuperAdmin: true });
    await expect(crearRestablecerDobleFactorPlataforma(dobleFactor, registro)(actor, objetivoId))
      .rejects.toMatchObject({ codigo: "USR-NO-MIEMBRO" });
    expect(dobleFactor.eliminarFactoresDeUsuario).not.toHaveBeenCalled();
  });
});

describe("RN-AUT-21: el cambio de clave por recuperación revoca lo recordado", () => {
  it("revoca dispositivos y sesiones conservando los códigos de respaldo", async () => {
    const registro = registroFalso();
    await crearRevocarDatosAlCambiarClave(registro)(objetivoId);
    expect(registro.revocarDispositivosYSesionesPropios).toHaveBeenCalledWith(objetivoId);
    expect(registro.revocarDatosPropios).not.toHaveBeenCalled();
  });
});
