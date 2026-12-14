import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import { exigirPermiso } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "../shared/EscrituraMcp";
import type { EmpleadoId } from "@/domain/shared/Ids";

type FaltaId = IdDe<"Falta">;
const tiposCertificado = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

export interface ResultadoJustificacionMcp {
  readonly faltaId: FaltaId;
  readonly empleadoId: EmpleadoId;
  readonly estado: string;
  readonly repetida: boolean;
}

export interface RegistroJustificacionMcp {
  justificarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, falta: FaltaId, texto: string,
  ): Promise<ResultadoJustificacionMcp>;
}

/**
 * TK-89 · UC-18 por MCP sin canal binario: solo cuando el tipo guardado en
 * la falta no exige certificado. Si lo exige, la carga sigue por la web.
 */
export function crearJustificarFaltaMcp(registro: RegistroJustificacionMcp) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, falta: FaltaId, texto: string,
  ): Promise<ResultadoJustificacionMcp> => {
    exigirPermiso(actor, "faltas:justificar");
    // Sin preconsulta: la SQL reclama la clave antes de mirar la falta, para
    // que un reintento tras el éxito devuelva el resultado guardado en vez
    // de ver el estado ya cambiado y fallar como transición inválida.
    const limpio = texto.trim();
    if (!limpio) throw new DomainError("FAL-JUSTIFICACION-INCOMPLETA");
    return registro.justificarMcp(actor, sello, falta, limpio);
  };
}

export function crearJustificarFalta(registro: {
  consultarParaJustificar(usuario: ContextoUsuario, falta: FaltaId): Promise<{ exigeCertificado: boolean; estado: string } | null>;
  guardar(usuario: ContextoUsuario, falta: FaltaId, texto: string, certificado?: File): Promise<void>;
}) {
  return async (actor: ContextoUsuario, falta: FaltaId, texto: string, certificado?: File): Promise<void> => {
    exigirPermiso(actor, "faltas:justificar");
    // La consulta previa resuelve el alcance (RN-AUT-04, RN-FAL-08, TK-47):
    // el titular sobre su falta, o ADMIN/RRHH sobre cualquier falta de la
    // empresa activa; fuera de eso, no hay fila y se rechaza sin guardar.
    const paraJustificar = await registro.consultarParaJustificar(actor, falta);
    if (!paraJustificar) throw new DomainError("AUT-FUERA-DE-ALCANCE");
    if (paraJustificar.estado !== "SIN_JUSTIFICAR" && paraJustificar.estado !== "RECHAZADA") {
      throw new DomainError("FAL-TRANSICION-INVALIDA");
    }
    const justificacion = texto.trim();
    if (!justificacion || (paraJustificar.exigeCertificado && (!certificado || certificado.size === 0))) {
      throw new DomainError("FAL-JUSTIFICACION-INCOMPLETA");
    }
    if (certificado && (!tiposCertificado.has(certificado.type) || certificado.size === 0 || certificado.size > 10485760)) {
      throw new DomainError("FAL-JUSTIFICACION-INCOMPLETA");
    }
    await registro.guardar(actor, falta, justificacion, certificado);
  };
}
