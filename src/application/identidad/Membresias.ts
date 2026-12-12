import { DomainError } from "@/domain/shared/DomainError";
import type { CodigoPerfil } from "@/domain/identidad/Perfil";
import type { EmpresaId, UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

/**
 * TK-39: las membresías del usuario de la sesión, para la página de elección
 * de empresa (UC-55) y las invitaciones pendientes (UC-58). El actor puede
 * no tener empresa activa: por eso estos casos de uso no exigen permiso de
 * empresa, solo verifican la membresía contra la base.
 */
export interface MembresiaVista {
  readonly empresaId: EmpresaId;
  readonly nombre: string;
  readonly nombreFantasia: string | null;
  readonly perfil: CodigoPerfil;
  readonly estado: string;
  readonly empresaActiva: boolean;
}

export interface RegistroMembresias {
  misEmpresas(usuarioId: UsuarioId): Promise<readonly MembresiaVista[]>;
  aceptar(usuarioId: UsuarioId, empresaId: EmpresaId): Promise<void>;
  rechazar(usuarioId: UsuarioId, empresaId: EmpresaId): Promise<void>;
  registrarAcceso(usuarioId: UsuarioId, empresaId: EmpresaId): Promise<void>;
}

export function crearListarMisEmpresas(registro: RegistroMembresias) {
  return async (actor: ContextoUsuario): Promise<readonly MembresiaVista[]> =>
    registro.misEmpresas(actor.id);
}

export function crearElegirEmpresa(registro: RegistroMembresias) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId): Promise<void> => {
    const membresias = await registro.misEmpresas(actor.id);
    const valida = membresias.some(
      (m) => m.empresaId === empresaId && m.estado === "ACTIVA" && m.empresaActiva,
    );
    if (!valida) throw new DomainError("AUT-SIN-MEMBRESIA", { empresaId });
    await registro.registrarAcceso(actor.id, empresaId);
  };
}

export function crearAceptarInvitacion(registro: RegistroMembresias) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId): Promise<void> => {
    await registro.aceptar(actor.id, empresaId);
  };
}

export function crearRechazarInvitacion(registro: RegistroMembresias) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId): Promise<void> => {
    await registro.rechazar(actor.id, empresaId);
  };
}
