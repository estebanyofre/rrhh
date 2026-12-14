import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type { EmpleadoId } from "@/domain/shared/Ids";
import type { CampoOpcionalEmpleado } from "./DatosOpcionalesEmpleado";
import { validarDocumentosEmpleado } from "./DatosOpcionalesEmpleado";

export type DatosEditablesEmpleado = {
  readonly nombres: string;
  readonly apellido: string;
  readonly dni: string;
} & Partial<Record<CampoOpcionalEmpleado, string | null>>;

export interface ResultadoEdicionEmpleadoMcp {
  readonly empleadoId: EmpleadoId;
  readonly repetida: boolean;
}

export interface RegistroEdicionEmpleadoMcp {
  editarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: EmpleadoId, cambios: DatosEditablesEmpleado,
  ): Promise<ResultadoEdicionEmpleadoMcp>;
}

/** TK-89 · UC-07 por MCP. */
export function crearEditarEmpleadoMcp(registro: RegistroEdicionEmpleadoMcp) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: EmpleadoId, cambios: DatosEditablesEmpleado,
  ): Promise<ResultadoEdicionEmpleadoMcp> => {
    exigirPermiso(actor, "personal:escribir");
    validarDocumentosEmpleado(cambios);
    return registro.editarMcp(actor, sello, id, cambios);
  };
}

export function crearEditarEmpleado(registro: {
  editar(actor: ContextoUsuario, id: EmpleadoId, cambios: DatosEditablesEmpleado): Promise<void>;
}) {
  return async (actor: ContextoUsuario, id: EmpleadoId, cambios: DatosEditablesEmpleado): Promise<void> => {
    exigirPermiso(actor, "personal:escribir");
    validarDocumentosEmpleado(cambios);
    await registro.editar(actor, id, cambios);
  };
}
