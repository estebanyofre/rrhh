import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";

export interface CambioCategoriaEmpleado {
  readonly empleadoId: EmpleadoId;
  readonly categoriaId: IdDe<"Categoria">;
  readonly vigenteDesde: string;
  readonly motivo?: string;
}

export function crearCambiarCategoriaEmpleado(registro: {
  cambiarCategoria(actor: ContextoUsuario, datos: CambioCategoriaEmpleado): Promise<void>;
}) {
  return (actor: ContextoUsuario, datos: CambioCategoriaEmpleado) => {
    exigirPermiso(actor, "categorias:administrar");
    return registro.cambiarCategoria(actor, datos);
  };
}
