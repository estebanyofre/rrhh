import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId, EstablecimientoId } from "@/domain/shared/Ids";

/**
 * TK-70 · UC-82 (RN-LAB-01/02): asignación histórica de régimen laboral,
 * convenio y establecimiento a un legajo, con fuente y vigencia.
 */
export interface AsignacionLaboralDatos {
  readonly empleadoId: EmpleadoId;
  readonly establecimientoId: EstablecimientoId | null;
  readonly regimen: string;
  readonly convenio: string | null;
  readonly fuente: string;
  readonly validadoPor: string | null;
  readonly vigenteDesde: string;
  readonly motivo: string | null;
}

export function crearAsignarRegimenLaboral(registro: {
  asignarLaboral(actor: ContextoUsuario, datos: AsignacionLaboralDatos): Promise<void>;
}) {
  return async (actor: ContextoUsuario, datos: AsignacionLaboralDatos) => {
    exigirPermiso(actor, "personal:escribir");
    if (datos.regimen.trim() === "") throw new DomainError("LAB-REGIMEN-REQUERIDO");
    if (datos.fuente.trim() === "") throw new DomainError("LAB-FUENTE-REQUERIDA");
    return registro.asignarLaboral(actor, datos);
  };
}
