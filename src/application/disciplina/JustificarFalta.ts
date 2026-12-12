import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import { exigirPermiso } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";

type FaltaId = IdDe<"Falta">;
const tiposCertificado = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

export function crearJustificarFalta(registro: {
  consultarPropia(usuario: ContextoUsuario, falta: FaltaId): Promise<{ exigeCertificado: boolean; estado: string } | null>;
  guardar(usuario: ContextoUsuario, falta: FaltaId, texto: string, certificado?: File): Promise<void>;
}) {
  return async (actor: ContextoUsuario, falta: FaltaId, texto: string, certificado?: File): Promise<void> => {
    exigirPermiso(actor, "faltas:justificar");
    const propia = await registro.consultarPropia(actor, falta);
    if (!propia) throw new DomainError("AUT-FUERA-DE-ALCANCE");
    if (propia.estado !== "SIN_JUSTIFICAR" && propia.estado !== "RECHAZADA") {
      throw new DomainError("FAL-TRANSICION-INVALIDA");
    }
    const justificacion = texto.trim();
    if (!justificacion || (propia.exigeCertificado && (!certificado || certificado.size === 0))) {
      throw new DomainError("FAL-JUSTIFICACION-INCOMPLETA");
    }
    if (certificado && (!tiposCertificado.has(certificado.type) || certificado.size === 0 || certificado.size > 10485760)) {
      throw new DomainError("FAL-JUSTIFICACION-INCOMPLETA");
    }
    await registro.guardar(actor, falta, justificacion, certificado);
  };
}
