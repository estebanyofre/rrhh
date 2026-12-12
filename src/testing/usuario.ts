import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { PERMISOS_POR_PERFIL, type CodigoPermiso } from "@/domain/identidad/Permiso";
import type { CodigoPerfil } from "@/domain/identidad/Perfil";
import { empresaId as empresaDe, idDe, uuidDe, type UnidadNegocioId } from "@/domain/shared/Ids";

interface OpcionesDeUsuario {
  perfil?: CodigoPerfil;
  permisos?: readonly CodigoPermiso[];
  /** Unidades del alcance. Solo se usan cuando el perfil es JEFE_UNIDAD. */
  unidades?: readonly number[];
  id?: string;
  /** Empresa activa de la membresía. Por defecto, la 1. `null` = sin empresa activa. */
  empresaId?: number | null;
  /** Cuenta de plataforma: sin empresa ni permisos de empresa (TK-39). */
  esSuperAdmin?: boolean;
  /** TK-56: el usuario tiene el doble factor activo. Por defecto, no. */
  tieneDobleFactor?: boolean;
  /** TK-56: la sesión está verificada. Por defecto, sí. */
  sesionVerificada?: boolean;
}

/**
 * Arma un `ContextoUsuario` de prueba. Por defecto es un ADMIN con todos los
 * permisos; al indicar el perfil toma los permisos de la matriz real.
 */
export function unUsuario(opciones: OpcionesDeUsuario = {}): ContextoUsuario {
  const perfil = opciones.perfil ?? "ADMIN";
  const unidades: UnidadNegocioId[] | undefined = opciones.unidades?.map((unidad) => idDe<"UnidadNegocio">(unidad));

  const esSuperAdmin = opciones.esSuperAdmin ?? false;
  return {
    id: uuidDe<"Usuario">(opciones.id ?? "00000000-0000-4000-8000-000000000001"),
    email: "usuario@prueba.local",
    nombre: "Usuario de prueba",
    perfil: esSuperAdmin ? null : perfil,
    esSuperAdmin,
    empresaId: esSuperAdmin || opciones.empresaId === null ? null : empresaDe(opciones.empresaId ?? 1),
    permisos: new Set(opciones.permisos ?? PERMISOS_POR_PERFIL[perfil]),
    alcance: unidades ? { tipo: "UNIDADES", unidades } : { tipo: "TODAS" },
    tieneDobleFactor: opciones.tieneDobleFactor ?? false,
    sesionVerificada: opciones.sesionVerificada ?? true,
    empleadoId: null,
  };
}
