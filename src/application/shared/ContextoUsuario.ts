import type { CodigoPermiso as PermisoDePerfil } from "@/domain/identidad/Permiso";
import type { CodigoPerfil as PerfilDeSistema } from "@/domain/identidad/Perfil";
import type { EmpleadoId, EmpresaId, UnidadNegocioId, UsuarioId } from "@/domain/shared/Ids";

export type { CodigoPerfil } from "@/domain/identidad/Perfil";
export type { CodigoPermiso } from "@/domain/identidad/Permiso";

/**
 * Sobre qué unidades de negocio puede ejercer sus permisos un usuario.
 * El acceso al legajo propio no es un alcance: es un permiso de EMPLEADO que
 * todo usuario vinculado a un legajo suma (RN-AUT-08), y se resuelve con
 * `empleadoId`.
 */
export type Alcance =
  | { readonly tipo: "TODAS" }
  | { readonly tipo: "UNIDADES"; readonly unidades: readonly UnidadNegocioId[] };

/**
 * El usuario que ejecuta la operación: quién es, qué puede hacer y sobre qué.
 * Se arma al empezar cada petición y se pasa a todos los casos de uso.
 */
export interface ContextoUsuario {
  readonly id: UsuarioId;
  readonly email: string;
  readonly nombre: string;
  /**
   * Cuenta de plataforma (TK-39): crea empresas, invita a su primer ADMIN,
   * las suspende y ve estadísticas agregadas. Nunca tiene empresa activa ni
   * permisos de empresa, y no puede ser miembro de ninguna (RN-AUT-12).
   */
  readonly esSuperAdmin: boolean;
  /** Empresa activa de la sesión (la membresía en uso); `null` si no hay. */
  readonly empresaId: EmpresaId | null;
  /** Perfil **en la empresa activa**; `null` para el super admin o sin empresa. */
  readonly perfil: PerfilDeSistema | null;
  readonly permisos: ReadonlySet<PermisoDePerfil>;
  readonly alcance: Alcance;
  /** Legajo vinculado al usuario **en la empresa activa**, si tiene uno. */
  readonly empleadoId: EmpleadoId | null;
}
