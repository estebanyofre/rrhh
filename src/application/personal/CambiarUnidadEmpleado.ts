import { exigirAlcanceSobreUnidad, exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoId, UnidadNegocioId } from "@/domain/shared/Ids";

export interface CambioUnidadEmpleado {
  readonly empleadoId: EmpleadoId;
  readonly unidadId: UnidadNegocioId;
  readonly vigenteDesde: string;
  readonly motivo?: string;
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
