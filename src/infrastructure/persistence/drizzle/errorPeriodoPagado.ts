import { DomainError } from "@/domain/shared/DomainError";

export function propagarErrorPeriodoPagado(error: unknown): never {
  if (error instanceof Error && error.cause instanceof Error && error.cause.message === "FAL-PERIODO-PAGADO") {
    throw new DomainError("FAL-PERIODO-PAGADO");
  }
  throw error;
}
