import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

export interface DatosReingreso {
  readonly fechaReingreso: string;
  readonly unidadId: number;
  readonly categoriaId: number;
}

/** UC-97 · RN-LEG-01/02: reingresar un legajo egresado (sin nuevo período de prueba). */
export function crearRegistrarReingreso(registro: {
  reingresar(actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosReingreso): Promise<void>;
}) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosReingreso): Promise<void> => {
    exigirPermiso(actor, "personal:escribir");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fechaReingreso)) {
      throw new DomainError("LEG-FECHA-INVALIDA");
    }
    await registro.reingresar(actor, empleadoId, datos);
  };
}

/** UC-98 · RN-LEG-03: constancia de registración ante ARCA (art. 52). */
export function crearGuardarConstanciaRegistracion(registro: {
  guardar(actor: ContextoUsuario, empleadoId: EmpleadoId, constancia: string): Promise<void>;
}) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId, constancia: string): Promise<void> => {
    exigirPermiso(actor, "personal:escribir");
    const limpia = constancia.trim();
    if (limpia === "") throw new DomainError("LEG-CONSTANCIA-REQUERIDA");
    await registro.guardar(actor, empleadoId, limpia);
  };
}

export type TipoCertificado = "TRABAJO" | "SEGURIDAD_SOCIAL" | "CAPACITACIONES" | "COMPLETO";
export type CanalCertificado = "FISICO_SEDE" | "DIGITAL" | "ARCA_WEB";

export interface DatosEntregaCertificado {
  readonly tipo: TipoCertificado;
  readonly canal: CanalCertificado;
  readonly fechaEntrega: string;
  readonly evidencia: string | null;
}

/** UC-99 · RN-LEG-05: evidencia de entrega de certificados al egresar (art. 80). */
export function crearRegistrarEntregaCertificado(registro: {
  registrar(actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosEntregaCertificado): Promise<void>;
}) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosEntregaCertificado): Promise<void> => {
    exigirPermiso(actor, "personal:escribir");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fechaEntrega)) {
      throw new DomainError("LEG-FECHA-INVALIDA");
    }
    await registro.registrar(actor, empleadoId, {
      ...datos,
      evidencia: datos.evidencia?.trim() ? datos.evidencia.trim() : null,
    });
  };
}

export interface AltaPendienteVista {
  readonly empleadoId: number;
  readonly legajo: string;
  readonly empleado: string;
  readonly fechaIngreso: string;
  readonly finPrueba: string | null;
}

export interface CertificadoPendienteVista {
  readonly empleadoId: number;
  readonly legajo: string;
  readonly empleado: string;
  readonly fechaEgreso: string;
  readonly venceEl: string;
  readonly diasHabilesRestantes: number;
}

export interface PendientesLegajoVista {
  readonly altasPendientes: readonly AltaPendienteVista[];
  readonly certificadosPendientes: readonly CertificadoPendienteVista[];
}

/** UC-100 · RN-LEG-06: pendientes de registración y de certificados, con sus plazos. */
export function crearConsultarPendientesLegajo(lector: {
  consultar(actor: ContextoUsuario, hoy: string): Promise<PendientesLegajoVista>;
}) {
  return async (actor: ContextoUsuario, hoy: string): Promise<PendientesLegajoVista> => {
    exigirPermiso(actor, "personal:escribir");
    return lector.consultar(actor, hoy);
  };
}
