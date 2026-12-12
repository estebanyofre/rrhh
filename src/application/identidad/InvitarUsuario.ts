import { CODIGOS_DE_PERFIL, type CodigoPerfil } from "@/domain/identidad/Perfil";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId, UnidadNegocioId, UsuarioId } from "@/domain/shared/Ids";
import { exigirPermiso } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

export interface DatosInvitacion {
  readonly email: string;
  readonly nombres: string;
  readonly apellido: string;
  readonly perfil: CodigoPerfil;
  readonly unidades: readonly UnidadNegocioId[];
  readonly empleadoId?: EmpleadoId;
  readonly enviarCorreo?: boolean;
}

export interface ProveedorInvitaciones {
  invitar(email: string, enviarCorreo: boolean): Promise<{ id: UsuarioId; enlace: string | undefined }>;
  eliminarInvitacion(id: UsuarioId): Promise<void>;
}

export interface RegistroInvitacion {
  registrar(actor: ContextoUsuario, id: UsuarioId, datos: DatosInvitacion): Promise<void>;
  /**
   * TK-39 · UC-54: si el correo ya tiene usuario global, crea su membresia
   * PENDIENTE en la empresa activa y devuelve su id, sin recrear la cuenta.
   * Devuelve `null` si el correo no existe (flujo de alta nueva por Auth).
   */
  invitarExistente(actor: ContextoUsuario, datos: DatosInvitacion): Promise<UsuarioId | null>;
}

export function perfilesParaInvitar(actor: ContextoUsuario): readonly CodigoPerfil[] {
  if (!actor.permisos.has("usuarios:administrar")) return [];
  if (actor.perfil === "ADMIN") return CODIGOS_DE_PERFIL;
  return actor.perfil === "RRHH" ? ["EMPLEADO", "JEFE_UNIDAD"] : [];
}

export function crearInvitarUsuario(auth: ProveedorInvitaciones, registro: RegistroInvitacion) {
  return async (
    actor: ContextoUsuario,
    datos: DatosInvitacion,
  ): Promise<{ id: UsuarioId; enlace: string | undefined; pendiente?: boolean }> => {
    exigirPermiso(actor, "usuarios:administrar");
    if (!perfilesParaInvitar(actor).includes(datos.perfil)) {
      throw new DomainError("AUT-PERMISO-INSUFICIENTE");
    }

    const unidades = datos.perfil === "JEFE_UNIDAD" ? [...new Set(datos.unidades)] : [];
    if (datos.perfil === "JEFE_UNIDAD" && unidades.length === 0) {
      throw new DomainError("USR-JEFE-SIN-UNIDAD");
    }
    const email = datos.email.trim().toLowerCase();

    // TK-39 · UC-54: quien ya existe no se recrea en Auth; queda PENDIENTE
    // hasta que acepte (UC-58). El super admin nunca es invitable.
    const existente = await registro.invitarExistente(actor, { ...datos, email, unidades });
    if (existente !== null) return { id: existente, enlace: undefined, pendiente: true };

    const { id, enlace } = await auth.invitar(email, datos.enviarCorreo ?? false);
    try {
      await registro.registrar(actor, id, { ...datos, email, unidades });
    } catch (error) {
      // Solo se compensa un rechazo confirmado: un fallo de conexión puede
      // ocurrir después de que PostgreSQL haya confirmado la transacción.
      if (error instanceof DomainError) {
        try {
          await auth.eliminarInvitacion(id);
        } catch (errorCompensacion) {
          throw new AggregateError([error, errorCompensacion], "No se pudo revertir la invitación");
        }
      }
      throw error;
    }
    return { id, enlace };
  };
}
