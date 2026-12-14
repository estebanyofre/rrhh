import { exigirAlcanceSobreUnidad, exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type { EmpleadoId, UnidadNegocioId } from "@/domain/shared/Ids";

export interface CambioUnidadEmpleado {
  readonly empleadoId: EmpleadoId;
  readonly unidadId: UnidadNegocioId;
  readonly vigenteDesde: string;
  readonly motivo?: string;
}

export interface ResultadoCambioUnidadEmpleadoMcp {
  readonly empleadoId: EmpleadoId;
  readonly unidadId: UnidadNegocioId;
  readonly vigenteDesde: string;
  readonly repetida: boolean;
}

export interface RegistroCambioUnidadEmpleadoMcp {
  cambiarUnidadMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: CambioUnidadEmpleado,
  ): Promise<ResultadoCambioUnidadEmpleadoMcp>;
}

/** TK-89 · UC-09 por MCP. */
export function crearCambiarUnidadEmpleadoMcp(registro: RegistroCambioUnidadEmpleadoMcp) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: CambioUnidadEmpleado,
  ): Promise<ResultadoCambioUnidadEmpleadoMcp> => {
    exigirPermiso(actor, "personal:escribir");
    exigirAlcanceSobreUnidad(actor, datos.unidadId);
    return registro.cambiarUnidadMcp(actor, sello, datos);
  };
}

export function crearCambiarUnidadEmpleado(registro: {
  cambiarUnidad(actor: ContextoUsuario, datos: CambioUnidadEmpleado): Promise<void>;
}) {
  return (actor: ContextoUsuario, datos: CambioUnidadEmpleado) => {
    exigirPermiso(actor, "personal:escribir");
    exigirAlcanceSobreUnidad(actor, datos.unidadId);
    return registro.cambiarUnidad(actor, datos);
  };
}
