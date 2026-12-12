import { DomainError } from "@/domain/shared/DomainError";
import type { EmpresaId, UsuarioId } from "@/domain/shared/Ids";
import type { ProveedorInvitaciones } from "../identidad/InvitarUsuario";
import { exigirPlataforma } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

/**
 * TK-39 (ADR 0015): operaciones de plataforma del super admin. Nunca tocan
 * datos de una empresa: solo el alta de empresas, su primer administrador,
 * la suspensión y las estadísticas agregadas (RN-AUT-11).
 */
export interface EmpresaPlataformaResumen {
  readonly id: EmpresaId;
  readonly nombre: string;
  readonly activa: boolean;
  readonly usuariosActivos: number;
  readonly empleados: number;
  readonly ultimoAcceso: string | null;
  readonly primerAdmin: string;
  readonly primerAdminUsuario: UsuarioId | null;
  readonly primerAdminEmail: string | null;
}

export interface VistaPlataforma {
  readonly empresas: readonly EmpresaPlataformaResumen[];
  readonly totales: {
    readonly empresas: number;
    readonly activas: number;
    readonly membresiasActivas: number;
    readonly empleados: number;
  };
}

export interface DatosEmpresaPlataforma {
  readonly nombre: string;
  readonly razonSocial?: string | null;
  readonly cuit?: string | null;
  readonly nombreFantasia?: string | null;
}

export interface DatosPrimerAdmin {
  readonly email: string;
  readonly nombres: string;
  readonly apellido: string;
}

export interface RegistroPlataforma {
  listar(actor: ContextoUsuario): Promise<readonly EmpresaPlataformaResumen[]>;
  crearEmpresa(actor: ContextoUsuario, datos: DatosEmpresaPlataforma): Promise<EmpresaId>;
  /** Devuelve `true` si el correo ya existía y quedó PENDIENTE (UC-58). */
  invitarPrimerAdminExistente(actor: ContextoUsuario, empresaId: EmpresaId, email: string): Promise<boolean>;
  registrarPrimerAdmin(
    actor: ContextoUsuario,
    empresaId: EmpresaId,
    id: UsuarioId,
    datos: DatosPrimerAdmin,
  ): Promise<void>;
  cambiarActiva(actor: ContextoUsuario, empresaId: EmpresaId, activa: boolean): Promise<void>;
  cancelarInvitacionPendiente(
    actor: ContextoUsuario,
    empresaId: EmpresaId,
    objetivo: UsuarioId,
  ): Promise<void>;
}

export function crearListarPlataforma(registro: RegistroPlataforma) {
  return async (actor: ContextoUsuario): Promise<VistaPlataforma> => {
    exigirPlataforma(actor);
    const empresas = await registro.listar(actor);
    return {
      empresas,
      totales: {
        empresas: empresas.length,
        activas: empresas.filter((e) => e.activa).length,
        membresiasActivas: empresas.reduce((suma, e) => suma + e.usuariosActivos, 0),
        empleados: empresas.reduce((suma, e) => suma + e.empleados, 0),
      },
    };
  };
}

export function crearCrearEmpresaPlataforma(auth: ProveedorInvitaciones, registro: RegistroPlataforma) {
  return async (
    actor: ContextoUsuario,
    datos: DatosEmpresaPlataforma & DatosPrimerAdmin,
  ): Promise<{ empresaId: EmpresaId; primerAdmin: "invitado" | "pendiente" }> => {
    exigirPlataforma(actor);
    const razonSocial = datos.razonSocial?.trim() ?? "";
    const cuit = datos.cuit?.trim() ?? "";
    const nombreFantasia = datos.nombreFantasia?.trim() ?? "";
    const empresa: DatosEmpresaPlataforma = {
      nombre: datos.nombre.trim(),
      razonSocial: razonSocial || null,
      cuit: cuit || null,
      nombreFantasia: nombreFantasia || null,
    };
    if (!empresa.nombre) throw new DomainError("PLT-NOMBRE-VACIO");
    if (empresa.cuit && !/^\d{11}$/.test(empresa.cuit)) {
      throw new DomainError("ORG-EMPRESA-CUIT-INVALIDO");
    }
    const primerAdmin: DatosPrimerAdmin = {
      email: datos.email.trim().toLowerCase(),
      nombres: datos.nombres.trim(),
      apellido: datos.apellido.trim(),
    };

    const empresaIdCreada = await registro.crearEmpresa(actor, empresa);
    const resultado = await invitarPrimerAdmin(auth, registro, actor, empresaIdCreada, primerAdmin);
    return { empresaId: empresaIdCreada, primerAdmin: resultado };
  };
}

/**
 * Primer administrador de una empresa que ya existe (alta inmediata o cuando
 * la invitación original falló): existente → PENDIENTE; nuevo → invitación
 * de Auth con compensación si el registro rechaza (como UC-02).
 */
async function invitarPrimerAdmin(
  auth: ProveedorInvitaciones,
  registro: RegistroPlataforma,
  actor: ContextoUsuario,
  empresaId: EmpresaId,
  primerAdmin: DatosPrimerAdmin,
): Promise<"invitado" | "pendiente"> {
  const existente = await registro.invitarPrimerAdminExistente(actor, empresaId, primerAdmin.email);
  if (existente) return "pendiente";
  const { id } = await auth.invitar(primerAdmin.email, true);
  try {
    await registro.registrarPrimerAdmin(actor, empresaId, id, primerAdmin);
  } catch (error) {
    if (error instanceof DomainError) {
      try {
        await auth.eliminarInvitacion(id);
      } catch (errorCompensacion) {
        throw new AggregateError([error, errorCompensacion], "No se pudo revertir la invitación");
      }
    }
    throw error;
  }
  return "invitado";
}

export function crearInvitarPrimerAdminPlataforma(auth: ProveedorInvitaciones, registro: RegistroPlataforma) {
  return async (
    actor: ContextoUsuario,
    empresaId: EmpresaId,
    datos: DatosPrimerAdmin,
  ): Promise<{ primerAdmin: "invitado" | "pendiente" }> => {
    exigirPlataforma(actor);
    const primerAdmin: DatosPrimerAdmin = {
      email: datos.email.trim().toLowerCase(),
      nombres: datos.nombres.trim(),
      apellido: datos.apellido.trim(),
    };
    return { primerAdmin: await invitarPrimerAdmin(auth, registro, actor, empresaId, primerAdmin) };
  };
}

export function crearCambiarActivaEmpresa(registro: RegistroPlataforma) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId, activa: boolean): Promise<void> => {
    exigirPlataforma(actor);
    await registro.cambiarActiva(actor, empresaId, activa);
  };
}

export function crearCancelarInvitacionPlataforma(registro: RegistroPlataforma) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId, objetivo: UsuarioId): Promise<void> => {
    exigirPlataforma(actor);
    await registro.cancelarInvitacionPendiente(actor, empresaId, objetivo);
  };
}
