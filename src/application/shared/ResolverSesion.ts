import type { EmpresaId, UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "./ContextoUsuario";

/** Verifica la sesión con el proveedor de identidad, no con datos del cliente. */
export interface VerificadorSesion {
  verificar(): Promise<UsuarioId | null>;
}

/** Carga el estado y los permisos actuales desde una fuente de confianza. */
export interface LectorContextoUsuario {
  cargar(id: UsuarioId, empresaId: EmpresaId | null): Promise<{
    contexto: ContextoUsuario;
    activo: boolean;
    perfilActivo: boolean;
  } | null>;
}

/**
 * La sesión es válida si el usuario global está activo y el contexto es el
 * suyo. Con empresa activa se exige además el perfil activo (RN-AUT-02);
 * el super admin pasa por `perfilActivo` de plataforma y quien todavía no
 * eligió empresa conserva sesión para resolverla en la página de elección
 * (TK-39), sin ningún permiso de empresa.
 */
export function admiteSesion(usuario: {
  contexto: ContextoUsuario;
  activo: boolean;
  perfilActivo: boolean;
}): boolean {
  const { contexto, activo, perfilActivo } = usuario;
  return activo && (perfilActivo || contexto.esSuperAdmin || contexto.empresaId === null);
}

export function crearResolverSesion(
  verificador: VerificadorSesion,
  lector: LectorContextoUsuario,
  leerEmpresaActiva: () => Promise<EmpresaId | null> = async () => null,
) {
  return async (): Promise<ContextoUsuario | null> => {
    const id = await verificador.verificar();
    if (!id) return null;
    const usuario = await lector.cargar(id, await leerEmpresaActiva());
    if (!usuario || !admiteSesion(usuario) || usuario.contexto.id !== id) return null;
    return usuario.contexto;
  };
}
