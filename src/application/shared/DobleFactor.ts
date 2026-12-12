import type { UsuarioId } from "@/domain/shared/Ids";

/** Nombre de la cookie del dispositivo recordado (30 días, httpOnly; RN-AUT-19). */
export const NOMBRE_COOKIE_DISPOSITIVO = "rrhh_dispositivo";

/**
 * Puerto del doble factor sobre el proveedor de identidad (TK-56, ADR 0019).
 * La implementación concreta vive en infraestructura y habla con Supabase
 * Auth (`auth.mfa.*`); el dominio y los casos de uso no conocen al proveedor.
 * Los nombres técnicos (factor, enrolamiento) quedan en este puerto y nunca
 * llegan a la interfaz.
 */

export interface FactorDobleFactor {
  readonly id: string;
  /** Solo un factor verificado obliga a verificar en cada ingreso. */
  readonly verificado: boolean;
  readonly tipo: string;
}

export interface InscripcionDobleFactor {
  readonly factorId: string;
  /** Imagen del QR lista para mostrar (data URI del proveedor). */
  readonly codigoQr: string;
  /** Secreto para cargar la app a mano, si no se escanea el QR. */
  readonly secreto: string;
  readonly uri: string;
}

export interface DetalleSesionDobleFactor {
  readonly usuarioId: UsuarioId;
  /** Identificador de sesión de los claims firmados; `null` si no vino. */
  readonly sessionId: string | null;
  /** La sesión ya presentó el código de la app en este ingreso. */
  readonly esAal2: boolean;
}

export interface DobleFactor {
  /** Empieza el alta de un factor nuevo, todavía sin verificar. */
  enrolar(): Promise<InscripcionDobleFactor>;
  /** Presenta un código de la app contra un factor (alta o ingreso). */
  verificar(factorId: string, codigo: string): Promise<boolean>;
  /** Factores de la sesión actual, verificados y sin verificar. */
  listarFactores(): Promise<readonly FactorDobleFactor[]>;
  /** Quita un factor de la sesión actual (al desactivar, UC-70). */
  desenrolar(factorId: string): Promise<boolean>;
  /**
   * Quita todos los factores de otra persona (restablecimiento, UC-71/UC-72).
   * Usa la API de administración del proveedor: nunca va con la sesión del
   * operador.
   */
  eliminarFactoresDeUsuario(objetivo: UsuarioId): Promise<boolean>;
  /** Quién es la sesión actual y en qué nivel de verificación está. */
  detalleSesion(): Promise<DetalleSesionDobleFactor | null>;
}
