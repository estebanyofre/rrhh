import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { PERMISOS_POR_PERFIL, type CodigoPermiso } from "@/domain/identidad/Permiso";
import type { CodigoPerfil } from "@/domain/identidad/Perfil";
import { idDe, uuidDe, type UnidadNegocioId } from "@/domain/shared/Ids";

interface OpcionesDeUsuario {
  perfil?: CodigoPerfil;
  permisos?: readonly CodigoPermiso[];
  /** Unidades del alcance. Solo se usan cuando el perfil es JEFE_UNIDAD. */
  unidades?: readonly number[];
  id?: string;
}

/**
 * Arma un `ContextoUsuario` de prueba. Por defecto es un ADMIN con todos los
 * permisos; al indicar el perfil toma los permisos de la matriz real.
 */
export function unUsuario(opciones: OpcionesDeUsuario = {}): ContextoUsuario {
  const perfil = opciones.perfil ?? "ADMIN";
  const unidades: UnidadNegocioId[] | undefined = opciones.unidades?.map((unidad) => idDe<"UnidadNegocio">(unidad));

  return {
    id: uuidDe<"Usuario">(opciones.id ?? "00000000-0000-4000-8000-000000000001"),
    email: "usuario@prueba.local",
    nombre: "Usuario de prueba",
    perfil,
    permisos: new Set(opciones.permisos ?? PERMISOS_POR_PERFIL[perfil]),
    alcance: unidades ? { tipo: "UNIDADES", unidades } : { tipo: "TODAS" },
    empleadoId: null,
  };
}
