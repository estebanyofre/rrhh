import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { TipoLicenciaId } from "@/domain/shared/Ids";

/** TK-73 · RN-LIC-01: unidad de cómputo del tipo (días corridos o hábiles). */
export type UnidadLicencia = "CORRIDOS" | "HABILES";

/** TK-73 · RN-LIC-01: naturaleza del tipo, para efectos y revisión. */
export type CategoriaLicencia = "ESPECIAL" | "ENFERMEDAD_INCULPABLE" | "MATERNIDAD" | "OTRA";

/** UC-85 · RN-LIC-01: catálogo de tipos de licencia de la empresa activa. */
export interface TipoLicenciaVista {
  readonly id: TipoLicenciaId;
  readonly codigo: string;
  readonly nombre: string;
  readonly unidad: string;
  readonly dias: number | null;
  readonly remunerada: boolean;
  readonly exigeCertificado: boolean;
  readonly categoria: string;
  readonly activa: boolean;
}

export interface DatosTipoLicencia {
  readonly codigo: string;
  readonly nombre: string;
  readonly unidad: UnidadLicencia;
  readonly dias: number | null;
  readonly remunerada: boolean;
  readonly exigeCertificado: boolean;
  readonly categoria: CategoriaLicencia;
}

export function crearGuardarTipoLicencia(registro: {
  guardarTipo(actor: ContextoUsuario, datos: DatosTipoLicencia): Promise<TipoLicenciaId>;
}) {
  return async (actor: ContextoUsuario, datos: DatosTipoLicencia): Promise<TipoLicenciaId> => {
    exigirPermiso(actor, "licencias:administrar");
    if (datos.codigo.trim() === "") throw new DomainError("LIC-TIPO-CODIGO-REQUERIDO");
    if (datos.nombre.trim() === "") throw new DomainError("LIC-TIPO-NOMBRE-REQUERIDO");
    if (datos.dias !== null && (!Number.isInteger(datos.dias) || datos.dias < 1)) {
      throw new DomainError("LIC-TIPO-DIAS-INVALIDOS");
    }
    return registro.guardarTipo(actor, { ...datos, codigo: datos.codigo.trim(), nombre: datos.nombre.trim() });
  };
}

export function crearDesactivarTipoLicencia(registro: {
  desactivarTipo(actor: ContextoUsuario, tipo: TipoLicenciaId): Promise<void>;
}) {
  return async (actor: ContextoUsuario, tipo: TipoLicenciaId): Promise<void> => {
    exigirPermiso(actor, "licencias:administrar");
    await registro.desactivarTipo(actor, tipo);
  };
}

export function crearListarTiposLicencia(lector: {
  listarTipos(actor: ContextoUsuario): Promise<readonly TipoLicenciaVista[]>;
}) {
  return async (actor: ContextoUsuario) => {
    exigirPermiso(actor, "licencias:leer");
    return lector.listarTipos(actor);
  };
}
