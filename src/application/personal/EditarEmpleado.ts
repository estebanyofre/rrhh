import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoId } from "@/domain/shared/Ids";
import type { CampoOpcionalEmpleado } from "./DatosOpcionalesEmpleado";
import { validarDocumentosEmpleado } from "./DatosOpcionalesEmpleado";

export type DatosEditablesEmpleado = {
  readonly nombres: string;
  readonly apellido: string;
  readonly dni: string;
} & Partial<Record<CampoOpcionalEmpleado, string | null>>;

export function crearEditarEmpleado(registro: {
  editar(actor: ContextoUsuario, id: EmpleadoId, cambios: DatosEditablesEmpleado): Promise<void>;
}) {
  return async (actor: ContextoUsuario, id: EmpleadoId, cambios: DatosEditablesEmpleado): Promise<void> => {
    exigirPermiso(actor, "personal:escribir");
    validarDocumentosEmpleado(cambios);
    await registro.editar(actor, id, cambios);
  };
}
