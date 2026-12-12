import { DomainError } from "@/domain/shared/DomainError";
import type { UsuarioId } from "@/domain/shared/Ids";
import {
  CANTIDAD_CODIGOS_RESPALDO,
  esCodigoDeAppValido,
  esCodigoRespaldoValido,
  normalizarCodigoRespaldo,
} from "@/domain/identidad/DobleFactor";
import type { DobleFactor } from "../shared/DobleFactor";
import { exigirPermiso, exigirPlataforma, exigirSesionVerificada } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

/**
 * TK-56 (ADR 0019): casos de uso del doble factor, UC-65 a UC-72 y la
 * revocación de RN-AUT-21. Lo propio se resuelve contra la sesión actual;
 * el restablecimiento de otra persona sigue el mismo alcance que UC-60
 * (empresa) y UC-64 (plataforma), y la base vuelve a comprobarlo antes de
 * revocar y auditar.
 */

export interface DispositivoResumen {
  readonly id: number;
  readonly nombre: string;
  readonly creadoEn: string;
  readonly expiraEn: string;
  readonly ultimoUso: string | null;
}

/**
 * Registro propio del doble factor (sección 2 del ticket): códigos de
 * respaldo, dispositivos recordados y sesiones verificadas. Los códigos y
 * los tokens llegan en claro desde la infraestructura que los genera y en
 * la base quedan solo como hash (RN-AUT-18, RN-AUT-19).
 */
export interface RegistroDobleFactor {
  reemplazarCodigos(actorId: UsuarioId, codigosEnClaro: readonly string[]): Promise<void>;
  consumirCodigo(actorId: UsuarioId, codigoNormalizado: string, sessionId: string): Promise<boolean>;
  registrarDispositivo(actorId: UsuarioId, hashToken: string, nombre: string): Promise<void>;
  validarDispositivo(actorId: UsuarioId, hashToken: string): Promise<boolean>;
  registrarSesionVerificada(actorId: UsuarioId, sessionId: string, motivo: "dispositivo" | "respaldo"): Promise<void>;
  listarDispositivos(actorId: UsuarioId): Promise<readonly DispositivoResumen[]>;
  revocarDispositivo(actorId: UsuarioId, dispositivoId: number): Promise<void>;
  revocarDatosPropios(actorId: UsuarioId): Promise<void>;
  /** RN-AUT-21 (recuperación): dispositivos y sesiones, conservando los códigos. */
  revocarDispositivosYSesionesPropios(actorId: UsuarioId): Promise<void>;
  puedeRestablecer(actor: ContextoUsuario, objetivo: UsuarioId): Promise<boolean>;
  puedeRestablecerPlataforma(actor: ContextoUsuario, objetivo: UsuarioId): Promise<boolean>;
  revocarDatosDe(actor: ContextoUsuario, objetivo: UsuarioId, origen: "empresa" | "plataforma"): Promise<void>;
}

/** Genera los códigos de respaldo en claro para mostrarlos una sola vez. */
export interface GeneradorCodigosRespaldo {
  generar(): readonly string[];
}

/** Genera el token de la cookie del dispositivo y el hash que se guarda. */
export interface GeneradorDispositivos {
  nuevo(): { readonly token: string; readonly hash: string };
}

export interface RecordarDispositivo {
  readonly recordar: boolean;
  readonly nombreDispositivo: string;
}

function errorCodigoInvalido(): DomainError {
  return new DomainError("DFA-CODIGO-INVALIDO");
}

function codigosNuevos(generador: GeneradorCodigosRespaldo): readonly string[] {
  const codigos = generador.generar();
  if (codigos.length !== CANTIDAD_CODIGOS_RESPALDO || !codigos.every((codigo) => esCodigoRespaldoValido(codigo))) {
    throw new DomainError("DFA-CODIGOS-INVALIDOS");
  }
  return codigos;
}

async function tokenSiRecuerda(
  actorId: UsuarioId,
  registro: RegistroDobleFactor,
  generador: GeneradorDispositivos,
  recordar: RecordarDispositivo,
): Promise<{ readonly tokenDispositivo?: string }> {
  if (!recordar.recordar) return {};
  const nuevo = generador.nuevo();
  await registro.registrarDispositivo(actorId, nuevo.hash, recordar.nombreDispositivo);
  return { tokenDispositivo: nuevo.token };
}

/** UC-65 (paso 1): empieza el alta y devuelve QR y secreto para la app. */
export function crearIniciarActivacionDobleFactor(dobleFactor: DobleFactor) {
  return async (actor: ContextoUsuario) => {
    if (actor.tieneDobleFactor) throw new DomainError("AUT-YA-ACTIVO");
    exigirSesionVerificada(actor);
    return dobleFactor.enrolar();
  };
}

/** UC-65 (paso 2): confirma con el primer código y entrega los respaldos. */
export function crearConfirmarActivacionDobleFactor(
  dobleFactor: DobleFactor,
  registro: RegistroDobleFactor,
  generador: GeneradorCodigosRespaldo,
) {
  return async (actor: ContextoUsuario, factorId: string, codigo: string): Promise<{ codigosRespaldo: readonly string[] }> => {
    if (actor.tieneDobleFactor) throw new DomainError("AUT-YA-ACTIVO");
    if (!esCodigoDeAppValido(codigo)) throw errorCodigoInvalido();
    if (!(await dobleFactor.verificar(factorId, codigo.replace(/\s+/g, "")))) throw errorCodigoInvalido();
    const codigosRespaldo = codigosNuevos(generador);
    await registro.reemplazarCodigos(actor.id, codigosRespaldo);
    return { codigosRespaldo };
  };
}

/** UC-66: verifica el código de la app con la sesión pendiente. */
export function crearVerificarCodigoAlIniciarSesion(
  dobleFactor: DobleFactor,
  registro: RegistroDobleFactor,
  generadorDispositivos: GeneradorDispositivos,
) {
  return async (
    actor: ContextoUsuario,
    codigo: string,
    recordar: RecordarDispositivo,
  ): Promise<{ tokenDispositivo?: string }> => {
    const detalle = await dobleFactor.detalleSesion();
    if (!detalle || detalle.usuarioId !== actor.id) {
      throw new DomainError("AUT-SIN-PERMISO", { usuarioId: actor.id });
    }
    if (!actor.tieneDobleFactor) return {};
    if (!esCodigoDeAppValido(codigo)) throw errorCodigoInvalido();
    const factor = (await dobleFactor.listarFactores()).find((f) => f.verificado);
    if (!factor) throw errorCodigoInvalido();
    if (!(await dobleFactor.verificar(factor.id, codigo.replace(/\s+/g, "")))) throw errorCodigoInvalido();
    return tokenSiRecuerda(actor.id, registro, generadorDispositivos, recordar);
  };
}

/** UC-67: un código de respaldo sin usar verifica la sesión, una sola vez. */
export function crearUsarCodigoRespaldo(
  dobleFactor: DobleFactor,
  registro: RegistroDobleFactor,
  generadorDispositivos: GeneradorDispositivos,
) {
  return async (
    actor: ContextoUsuario,
    codigo: string,
    recordar: RecordarDispositivo,
  ): Promise<{ tokenDispositivo?: string }> => {
    const detalle = await dobleFactor.detalleSesion();
    if (!detalle || detalle.usuarioId !== actor.id) {
      throw new DomainError("AUT-SIN-PERMISO", { usuarioId: actor.id });
    }
    if (!esCodigoRespaldoValido(codigo)) throw errorCodigoInvalido();
    if (!detalle.sessionId) throw errorCodigoInvalido();
    const consumido = await registro.consumirCodigo(
      actor.id,
      normalizarCodigoRespaldo(codigo),
      detalle.sessionId,
    );
    if (!consumido) throw errorCodigoInvalido();
    return tokenSiRecuerda(actor.id, registro, generadorDispositivos, recordar);
  };
}

/** UC-68: regenera los códigos de respaldo, visibles una sola vez. */
export function crearRegenerarCodigosRespaldo(registro: RegistroDobleFactor, generador: GeneradorCodigosRespaldo) {
  return async (actor: ContextoUsuario): Promise<{ codigosRespaldo: readonly string[] }> => {
    exigirSesionVerificada(actor);
    if (!actor.tieneDobleFactor) throw new DomainError("DFA-SIN-FACTOR");
    const codigosRespaldo = codigosNuevos(generador);
    await registro.reemplazarCodigos(actor.id, codigosRespaldo);
    return { codigosRespaldo };
  };
}

/** UC-65/UC-69 (consulta): estado propio y dispositivos recordados. */
export function crearConsultarSeguridadPropia(dobleFactor: DobleFactor, registro: RegistroDobleFactor) {
  return async (actor: ContextoUsuario) => {
    exigirSesionVerificada(actor);
    const factorVerificado = (await dobleFactor.listarFactores()).find((f) => f.verificado);
    return {
      tieneDobleFactor: actor.tieneDobleFactor,
      factorVerificadoId: factorVerificado?.id ?? null,
      dispositivos: await registro.listarDispositivos(actor.id),
    };
  };
}

/** UC-69: revoca un dispositivo recordado propio. */
export function crearRevocarDispositivoRecordado(registro: RegistroDobleFactor) {
  return async (actor: ContextoUsuario, dispositivoId: number): Promise<void> => {
    exigirSesionVerificada(actor);
    await registro.revocarDispositivo(actor.id, dispositivoId);
  };
}

/** UC-70: desactiva el doble factor y revoca lo recordado (RN-AUT-20/21). */
export function crearDesactivarDobleFactor(dobleFactor: DobleFactor, registro: RegistroDobleFactor) {
  return async (actor: ContextoUsuario): Promise<void> => {
    exigirSesionVerificada(actor);
    if (!actor.tieneDobleFactor) return;
    for (const factor of await dobleFactor.listarFactores()) {
      if (!factor.verificado) continue;
      if (!(await dobleFactor.desenrolar(factor.id))) {
        throw new DomainError("DFA-NO-DESACTIVADO");
      }
    }
    await registro.revocarDatosPropios(actor.id);
  };
}

/** UC-71: ADMIN o RRHH de la empresa restablece el doble factor ajeno. */
export function crearRestablecerDobleFactorEmpresa(
  dobleFactor: DobleFactor,
  registro: RegistroDobleFactor,
) {
  return async (actor: ContextoUsuario, objetivo: UsuarioId): Promise<void> => {
    exigirPermiso(actor, "usuarios:administrar");
    if (actor.perfil !== "ADMIN" && actor.perfil !== "RRHH") {
      throw new DomainError("AUT-SIN-PERMISO", { permiso: "usuarios:administrar" });
    }
    if (!(await registro.puedeRestablecer(actor, objetivo))) {
      throw new DomainError("USR-NO-MIEMBRO");
    }
    if (!(await dobleFactor.eliminarFactoresDeUsuario(objetivo))) {
      throw new DomainError("DFA-NO-RESTABLECIDO");
    }
    await registro.revocarDatosDe(actor, objetivo, "empresa");
  };
}

/** UC-72: el super admin restablece el doble factor ajeno. */
export function crearRestablecerDobleFactorPlataforma(
  dobleFactor: DobleFactor,
  registro: RegistroDobleFactor,
) {
  return async (actor: ContextoUsuario, objetivo: UsuarioId): Promise<void> => {
    exigirPlataforma(actor);
    if (!(await registro.puedeRestablecerPlataforma(actor, objetivo))) {
      throw new DomainError("USR-NO-MIEMBRO");
    }
    if (!(await dobleFactor.eliminarFactoresDeUsuario(objetivo))) {
      throw new DomainError("DFA-NO-RESTABLECIDO");
    }
    await registro.revocarDatosDe(actor, objetivo, "plataforma");
  };
}

/**
 * RN-AUT-21: al cambiar la contraseña por recuperación se revocan los
 * dispositivos recordados y las sesiones verificadas. Los códigos de
 * respaldo quedan: son el secreto que la persona guarda fuera del sistema
 * y el factor sigue activo tras recuperar la clave. Lo llama la pantalla
 * de aceptación con la identidad que el enlace ya verificó, aunque después
 * no haya acceso activo.
 */
export function crearRevocarDatosAlCambiarClave(registro: RegistroDobleFactor) {
  return async (usuarioId: UsuarioId): Promise<void> => {
    await registro.revocarDispositivosYSesionesPropios(usuarioId);
  };
}
