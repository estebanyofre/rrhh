import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { CodigoPermiso } from "@/application/shared/ContextoUsuario";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { UnitOfWork } from "@/application/shared/UnitOfWork";

export interface UnidadNegocioResumen {
  id: number;
  codigo: string;
  nombre: string;
  activa: boolean;
}

export interface ListarUnidades {
  (usuario: ContextoUsuario): Promise<UnidadNegocioResumen[]>;
}

/**
 * Consulta las unidades de negocio. Requiere `organizacion:administrar`:
 * la pantalla es de administración (docs/05-diseno-de-interfaz.md, 5.2).
 */
export function crearListarUnidades(
  uow: UnitOfWork,
  permiso: Extract<CodigoPermiso, "organizacion:administrar" | "usuarios:administrar"> = "organizacion:administrar",
): ListarUnidades {
  return async (usuario) => {
    exigirPermiso(usuario, permiso);
    return uow.ejecutar(usuario, async (repos) =>
      (await repos.organizacion.listarUnidades()).map((unidad) => ({
        id: unidad.id,
        codigo: unidad.codigo,
        nombre: unidad.nombre,
        activa: unidad.activa,
      })),
    );
  };
}
