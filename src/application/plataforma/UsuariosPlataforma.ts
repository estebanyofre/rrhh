import type { CodigoPerfil } from "@/domain/identidad/Perfil";
import type { EmpresaId, UnidadNegocioId, UsuarioId } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";
import type { ProveedorEnlaceRecuperacion } from "../identidad/GenerarRecuperacion";
import type { UnidadNegocioResumen } from "../organizacion/ListarUnidades";
import { exigirPlataforma } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

/**
 * TK-43 (ADR 0016, RN-AUT-11): el super admin administra los usuarios y las
 * membresías de todas las empresas. Nunca lee datos de negocio: identidad y
 * acceso solamente (UC-61 a UC-64).
 */
export interface UsuarioPlataformaResumen {
  readonly id: UsuarioId;
  readonly nombre: string;
  readonly nombres: string;
  readonly apellido: string;
  readonly email: string;
  readonly empresaId: EmpresaId;
  readonly empresaNombre: string;
  /** Perfil de la membresía en esa empresa. */
  readonly perfil: CodigoPerfil;
  readonly unidades: readonly string[];
  readonly unidadesIds: readonly UnidadNegocioId[];
  /** Activo de la membresía en esa empresa. */
  readonly activo: boolean;
  readonly estado: string;
  readonly ultimoAcceso: string | null;
  /** TK-56: tiene el doble factor activo («Doble factor» en el listado). */
  readonly dobleFactorActivo: boolean;
}

export interface RegistroUsuariosPlataforma {
  listar(actor: ContextoUsuario, empresaId: EmpresaId | null): Promise<readonly UsuarioPlataformaResumen[]>;
  listarUnidades(actor: ContextoUsuario, empresaId: EmpresaId): Promise<readonly UnidadNegocioResumen[]>;
  cambiarEstado(actor: ContextoUsuario, empresaId: EmpresaId, objetivo: UsuarioId, activo: boolean): Promise<void>;
  modificarPerfilYAlcance(
    actor: ContextoUsuario,
    empresaId: EmpresaId,
    objetivo: UsuarioId,
    perfil: CodigoPerfil,
    unidades: readonly UnidadNegocioId[],
  ): Promise<void>;
  editarNombre(actor: ContextoUsuario, objetivo: UsuarioId, nombres: string, apellido: string): Promise<void>;
  /**
   * UC-64: la base resuelve el correo del objetivo. Devuelve `null` si el
   * objetivo es super admin o no tiene membresías (RN-AUT-15).
   */
  correoParaRecuperacion(actor: ContextoUsuario, objetivo: UsuarioId): Promise<string | null>;
}

/** UC-61: una fila por usuario y empresa; `empresaId = null` lista todas. */
export function crearListarUsuariosPlataforma(registro: RegistroUsuariosPlataforma) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId | null): Promise<readonly UsuarioPlataformaResumen[]> => {
    exigirPlataforma(actor);
    return registro.listar(actor, empresaId);
  };
}

/** UC-62 (formulario): unidades de negocio de la empresa de la membresía. */
export function crearListarUnidadesEmpresa(registro: RegistroUsuariosPlataforma) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId): Promise<readonly UnidadNegocioResumen[]> => {
    exigirPlataforma(actor);
    return registro.listarUnidades(actor, empresaId);
  };
}

/** UC-62: activar o desactivar la membresía en una empresa. */
export function crearCambiarEstadoMembresia(registro: RegistroUsuariosPlataforma) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId, objetivo: UsuarioId, activo: boolean): Promise<void> => {
    exigirPlataforma(actor);
    await registro.cambiarEstado(actor, empresaId, objetivo, activo);
  };
}

/** UC-62: cambiar el perfil y las unidades de una membresía (RN-AUT-05). */
export function crearModificarMembresia(registro: RegistroUsuariosPlataforma) {
  return async (
    actor: ContextoUsuario,
    empresaId: EmpresaId,
    objetivo: UsuarioId,
    perfil: CodigoPerfil,
    unidades: readonly UnidadNegocioId[],
  ): Promise<void> => {
    exigirPlataforma(actor);
    const alcance = perfil === "JEFE_UNIDAD" ? [...new Set(unidades)] : [];
    if (perfil === "JEFE_UNIDAD" && !alcance.length) throw new DomainError("USR-JEFE-SIN-UNIDAD");
    await registro.modificarPerfilYAlcance(actor, empresaId, objetivo, perfil, alcance);
  };
}

/** UC-63: nombre y apellido son identidad global; el correo no se toca. */
export function crearEditarNombreUsuario(registro: RegistroUsuariosPlataforma) {
  return async (actor: ContextoUsuario, objetivo: UsuarioId, nombres: string, apellido: string): Promise<void> => {
    exigirPlataforma(actor);
    const datos = { nombres: nombres.trim(), apellido: apellido.trim() };
    if (!datos.nombres || !datos.apellido) throw new DomainError("USR-NOMBRE-VACIO");
    await registro.editarNombre(actor, objetivo, datos.nombres, datos.apellido);
  };
}

/**
 * UC-64 (RN-AUT-15): el super admin genera el enlace de recuperación para
 * cualquier usuario con membresía. La contraseña es global: el enlace la
 * cambia para todas sus empresas, pero no activa ni acepta membresía alguna.
 */
export function crearGenerarRecuperacionPlataforma(
  proveedor: ProveedorEnlaceRecuperacion,
  registro: RegistroUsuariosPlataforma,
) {
  return async (actor: ContextoUsuario, objetivo: UsuarioId): Promise<string> => {
    exigirPlataforma(actor);
    const email = await registro.correoParaRecuperacion(actor, objetivo);
    if (!email) throw new DomainError("USR-NO-MIEMBRO");
    return proveedor.enlaceRecuperacion(email);
  };
}
