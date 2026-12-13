import { DomainError } from "@/domain/shared/DomainError";
import type { ContextoUsuario } from "./ContextoUsuario";

export interface DocumentoParaBorrar {
  readonly tipo: "LEGAJO" | "CERTIFICADO";
  readonly objetivo: number;
  readonly documento: string;
}

export interface RegistroBorradoDocumento {
  preparar(actor: ContextoUsuario, destino: DocumentoParaBorrar, motivo: string):
    Promise<{ ruta: string | null; error: string | null }>;
  confirmar(actor: ContextoUsuario, destino: DocumentoParaBorrar): Promise<boolean>;
}

export function crearBorrarDocumento(
  registro: RegistroBorradoDocumento,
  eliminarArchivo: (ruta: string) => Promise<void>,
) {
  return async (actor: ContextoUsuario, destino: DocumentoParaBorrar, motivo: string): Promise<void> => {
    const permiso = destino.tipo === "LEGAJO" ? "personal:escribir" : "faltas:justificar";
    if (!actor.empresaId || (actor.perfil !== "ADMIN" && actor.perfil !== "RRHH") || !actor.permisos.has(permiso) ||
      (destino.tipo === "CERTIFICADO" && !actor.permisos.has("disciplina:leer"))) {
      throw new DomainError("AUT-SIN-PERMISO");
    }
    const { ruta, error } = await registro.preparar(actor, destino, motivo.trim());
    if (error) throw new DomainError(error);
    if (!ruta) return;

    try {
      await eliminarArchivo(ruta);
      if (await registro.confirmar(actor, destino)) return;
    } catch {
      // La preparación ya quedó guardada. El mismo objeto se puede volver a eliminar.
    }
    throw new DomainError("DOC-BORRADO-PENDIENTE");
  };
}
