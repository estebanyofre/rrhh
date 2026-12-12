import type { EmpresaId, UsuarioId } from "@/domain/shared/Ids";
import { sesionEstaVerificada } from "@/domain/identidad/DobleFactor";
import type { ContextoUsuario } from "./ContextoUsuario";

/** Verifica la sesión con el proveedor de identidad, no con datos del cliente. */
export interface VerificadorSesion {
  verificar(): Promise<UsuarioId | null>;
}

/**
 * TK-56: lo que la sesión verificado por el proveedor dice de su nivel de
 * verificación. Lo lee la implementación con los claims firmados; el dominio
 * combina esos datos con lo que guarda la base (RN-AUT-22).
 */
export interface DetalleDeSesion {
  readonly sessionId: string | null;
  readonly esAal2: boolean;
}

/** Carga el estado y los permisos actuales desde una fuente de confianza. */
export interface LectorContextoUsuario {
  cargar(
    id: UsuarioId,
    empresaId: EmpresaId | null,
    sessionId?: string | null,
  ): Promise<{
    contexto: ContextoUsuario;
    activo: boolean;
    perfilActivo: boolean;
    /** TK-56: factor verificado en el proveedor; si falta, se lee del contexto. */
    tieneDobleFactor?: boolean;
    /** TK-56: la sesión quedó registrada por dispositivo o por respaldo. */
    sesionRegistrada?: boolean;
  } | null>;
}

/**
 * La sesión es válida si el usuario global está activo y el contexto es el
 * suyo. Con empresa activa se exige además el perfil activo (RN-AUT-02);
 * el super admin pasa por `perfilActivo` de plataforma y quien todavía no
 * eligió empresa conserva sesión para resolverla en la página de elección
 * (TK-39), sin ningún permiso de empresa.
 *
 * TK-56: una sesión pendiente de doble factor conserva su contexto (con
 * `sesionVerificada: false`) para poder completar la verificación; ningún
 * caso de uso protegido la admite (RN-AUT-22).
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
  leerDetalleSesion: () => Promise<DetalleDeSesion | null> = async () => null,
) {
  return async (): Promise<ContextoUsuario | null> => {
    const id = await verificador.verificar();
    if (!id) return null;
    const detalle = await leerDetalleSesion();
    const usuario = await lector.cargar(id, await leerEmpresaActiva(), detalle?.sessionId ?? null);
    if (!usuario || !admiteSesion(usuario) || usuario.contexto.id !== id) return null;
    const tieneDobleFactor = usuario.tieneDobleFactor ?? usuario.contexto.tieneDobleFactor;
    if (tieneDobleFactor === usuario.contexto.tieneDobleFactor && usuario.sesionRegistrada === undefined && !detalle) {
      return usuario.contexto;
    }
    return {
      ...usuario.contexto,
      tieneDobleFactor,
      sesionVerificada: sesionEstaVerificada({
        tieneDobleFactor,
        esAal2: detalle?.esAal2 ?? false,
        sesionRegistrada: usuario.sesionRegistrada ?? false,
      }),
    };
  };
}
