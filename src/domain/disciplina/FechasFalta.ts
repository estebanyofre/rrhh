import { DomainError } from "@/domain/shared/DomainError";

/** RN-FAL-01. `hoy` es la fecha calendario de negocio que aporta el llamador. */
export function validarFechasFalta(desde: string, hasta: string, hoy: string): void {
  if (![desde, hasta, hoy].every(esFechaCalendario) || hasta < desde || desde > hoy) {
    throw new DomainError("FAL-FECHAS-INVALIDAS");
  }
}

function esFechaCalendario(valor: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return false;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const bisiesto = anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
  const diasPorMes = [31, bisiesto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return anio > 0 && dia > 0 && dia <= (diasPorMes[mes - 1] ?? 0);
}
