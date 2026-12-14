import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";

export interface CambioCategoriaEmpleado {
  readonly empleadoId: EmpleadoId;
  readonly categoriaId: IdDe<"Categoria">;
  readonly vigenteDesde: string;
  readonly motivo?: string;
}

export interface ResultadoCambioCategoriaEmpleadoMcp {
  readonly empleadoId: EmpleadoId;
  readonly categoriaId: IdDe<"Categoria">;
  readonly vigenteDesde: string;
  readonly repetida: boolean;
}

export interface RegistroCambioCategoriaEmpleadoMcp {
  cambiarCategoriaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: CambioCategoriaEmpleado,
  ): Promise<ResultadoCambioCategoriaEmpleadoMcp>;
}

/** TK-89 · UC-12 por MCP. */
export function crearCambiarCategoriaEmpleadoMcp(registro: RegistroCambioCategoriaEmpleadoMcp) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: CambioCategoriaEmpleado,
  ): Promise<ResultadoCambioCategoriaEmpleadoMcp> => {
    exigirPermiso(actor, "categorias:administrar");
    return registro.cambiarCategoriaMcp(actor, sello, datos);
  };
}

export function crearCambiarCategoriaEmpleado(registro: {
  cambiarCategoria(actor: ContextoUsuario, datos: CambioCategoriaEmpleado): Promise<void>;
}) {
  return (actor: ContextoUsuario, datos: CambioCategoriaEmpleado) => {
    exigirPermiso(actor, "categorias:administrar");
    return registro.cambiarCategoria(actor, datos);
  };
}
