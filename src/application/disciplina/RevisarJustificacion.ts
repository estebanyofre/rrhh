import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";

/** TK-89 · UC-19 por MCP: resultado mínimo; nunca expone motivo ni textos libres. */
export interface ResultadoRevisionFaltaMcp {
  readonly id: number;
  readonly empleadoId: EmpleadoId;
  readonly estado: string;
  readonly repetida: boolean;
}

export interface RegistroRevisionFaltaMcp {
  revisarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, falta: IdDe<"Falta">,
    aprobar: boolean, motivo: string | null,
  ): Promise<ResultadoRevisionFaltaMcp>;
}

export function crearRevisarJustificacionMcp(registro: RegistroRevisionFaltaMcp) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, falta: IdDe<"Falta">,
    aprobar: boolean, motivo: string | null,
  ): Promise<ResultadoRevisionFaltaMcp> => {
    exigirPermiso(actor, "faltas:revisar");
    const motivoLimpio = motivo?.trim() ? motivo.trim() : null;
    if (!aprobar && motivoLimpio === null) throw new DomainError("FAL-MOTIVO-REQUERIDO");
    return registro.revisarMcp(actor, sello, falta, aprobar, motivoLimpio);
  };
}
