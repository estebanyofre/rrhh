import type { CodigoPermiso as PermisoDePerfil } from "@/domain/identidad/Permiso";
import type { CodigoPerfil as PerfilDeSistema } from "@/domain/identidad/Perfil";
import type { EmpleadoId, UnidadNegocioId, UsuarioId } from "@/domain/shared/Ids";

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
  readonly perfil: PerfilDeSistema;
  readonly permisos: ReadonlySet<PermisoDePerfil>;
  readonly alcance: Alcance;
  /** Legajo vinculado al usuario, si tiene uno. */
  readonly empleadoId: EmpleadoId | null;
}
