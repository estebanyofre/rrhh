import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpresaId } from "@/domain/shared/Ids";
import type { TramoEscalaAntiguedad } from "@/domain/vacaciones/services/CalcularDiasVacaciones";

export function crearGuardarEscalaAntiguedad(registro: {
  reemplazar(actor: ContextoUsuario, empresa: EmpresaId, escala: readonly TramoEscalaAntiguedad[]): Promise<void>;
}) {
  return async (actor: ContextoUsuario, empresa: EmpresaId, escala: readonly TramoEscalaAntiguedad[]) => {
    exigirPermiso(actor, "vacaciones:administrar");
    const ordenada = [...escala].sort((a, b) => a.aniosDesde - b.aniosDesde);
    let siguiente = 0;
    for (const { aniosDesde, aniosHasta, dias } of ordenada) {
      if (!enteroSmallint(aniosDesde, 0) || !enteroSmallint(dias, 1) ||
          (aniosHasta !== null && !enteroSmallint(aniosHasta, aniosDesde + 1))) {
        throw new DomainError("VAC-ESCALA-INVALIDA");
      }
      if (aniosDesde < siguiente) throw new DomainError("VAC-ESCALA-SOLAPADA");
      if (aniosDesde > siguiente) throw new DomainError("VAC-ESCALA-INVALIDA");
      siguiente = aniosHasta === null ? Infinity : aniosHasta + 1;
    }
    if (siguiente !== Infinity) throw new DomainError("VAC-ESCALA-INVALIDA");
    await registro.reemplazar(actor, empresa, ordenada);
  };
}

function enteroSmallint(valor: number, minimo: number): boolean {
  return Number.isInteger(valor) && valor >= minimo && valor <= 32767;
}
