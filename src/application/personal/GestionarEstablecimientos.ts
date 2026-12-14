import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EstablecimientoId } from "@/domain/shared/Ids";

/** TK-70 · UC-83 (RN-LAB-04/05): establecimientos de la empresa activa. */
export interface EstablecimientoVista {
  readonly id: EstablecimientoId;
  readonly codigo: string;
  readonly nombre: string;
  readonly jurisdiccion: string | null;
  readonly activa: boolean;
}

export interface AltaEstablecimiento {
  readonly codigo: string;
  readonly nombre: string;
  readonly jurisdiccion: string | null;
}

export function crearEstablecimiento(registro: {
  guardarEstablecimiento(actor: ContextoUsuario, datos: AltaEstablecimiento): Promise<EstablecimientoId>;
}) {
  return async (actor: ContextoUsuario, datos: AltaEstablecimiento) => {
    exigirPermiso(actor, "personal:escribir");
    if (datos.codigo.trim() === "") throw new DomainError("LAB-CODIGO-REQUERIDO");
    if (datos.nombre.trim() === "") throw new DomainError("LAB-NOMBRE-REQUERIDO");
    return registro.guardarEstablecimiento(actor, datos);
  };
}

export function crearDesactivarEstablecimiento(registro: {
  desactivarEstablecimiento(actor: ContextoUsuario, id: EstablecimientoId): Promise<void>;
}) {
  return async (actor: ContextoUsuario, id: EstablecimientoId) => {
    exigirPermiso(actor, "personal:escribir");
    return registro.desactivarEstablecimiento(actor, id);
  };
}

export function crearListarEstablecimientos(lector: {
  listarEstablecimientos(actor: ContextoUsuario): Promise<readonly EstablecimientoVista[]>;
}) {
  return async (actor: ContextoUsuario) => {
    exigirPermiso(actor, "personal:leer");
    return lector.listarEstablecimientos(actor);
  };
}
