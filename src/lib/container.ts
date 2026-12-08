import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { crearListarUnidades } from "@/application/organizacion/ListarUnidades";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/DrizzleUnitOfWork";
import { obtenerDb } from "@/infrastructure/persistence/drizzle/cliente";
import { crearRepositoriosDrizzle } from "@/infrastructure/persistence/drizzle/repositorios";
import { obtenerContextoUsuario } from "@/infrastructure/supabase/contextoServidor";

/**
 * Contenedor de dependencias de una petición. Es el único punto por el que la
 * interfaz toca la infraestructura (docs/01-arquitectura.md, sección 6).
 *
 * La conexión se abre recién cuando un caso de uso la necesita: sin sesión no
 * hay motivo para tocar la base.
 */
export function crearContenedor() {
  let unidadDeTrabajo: DrizzleUnitOfWork | undefined;
  const uow = () =>
    (unidadDeTrabajo ??= new DrizzleUnitOfWork(obtenerDb(), crearRepositoriosDrizzle));

  return {
    sesion: {
      actual: obtenerContextoUsuario,
    },
    organizacion: {
      listarUnidades: async (usuario: ContextoUsuario) => crearListarUnidades(uow())(usuario),
    },
  } as const;
}
