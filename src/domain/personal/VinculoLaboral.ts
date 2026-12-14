import { diasCorridos } from "@/domain/vacaciones/services/SolicitudVacaciones";

export interface VinculoCerrado {
  readonly desde: string;
  readonly hasta: string;
}

const menos = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

function sumarDias(fechaIso: string, dias: number): string {
  return new Date(menos(fechaIso) + dias * 86_400_000).toISOString().slice(0, 10);
}

/** Sumar meses calendario con tope en el último día del mes destino. */
export function sumarMeses(fechaIso: string, meses: number): string {
  const [anio, mes, dia] = fechaIso.split("-").map(Number) as [number, number, number];
  const destino = new Date(Date.UTC(anio, mes - 1 + meses, 1));
  const anioDestino = destino.getUTCFullYear();
  const mesDestino = destino.getUTCMonth(); // 0-based
  const ultimoDia = new Date(Date.UTC(anioDestino, mesDestino + 1, 0)).getUTCDate();
  const diaFinal = Math.min(dia, ultimoDia);
  return `${anioDestino}-${String(mesDestino + 1).padStart(2, "0")}-${String(diaFinal).padStart(2, "0")}`;
}

/** TK-77 · RN-LEG-02 (art. 92 bis): fin del período de prueba base (6 meses). */
export function finPeriodoPrueba(fechaIngreso: string, meses = 6): string {
  return sumarMeses(fechaIngreso, meses);
}

/**
 * TK-77 · RN-LEG-01 (art. 18): la antigüedad anterior se computa solo si el
 * reingreso ocurre dentro de los 2 años del último cese; vencido ese plazo,
 * los días anteriores no cuentan. La suma es de días efectivamente
 * trabajados en los vínculos cerrados (sin sustituir la fecha de ingreso).
 */
export function antiguedadReconocidaDias(cerrados: readonly VinculoCerrado[], inicioActual: string): number {
  if (cerrados.length === 0) return 0;
  const ultimoHasta = cerrados.reduce((max, v) => (v.hasta > max ? v.hasta : max), cerrados[0]?.hasta ?? "");
  if (inicioActual > sumarMeses(ultimoHasta, 24)) return 0;
  return cerrados.reduce((total, v) => total + Math.max(diasCorridos(v.desde, v.hasta), 0), 0);
}

export function esDiaHabil(fechaIso: string): boolean {
  const diaSemana = new Date(menos(fechaIso)).getUTCDay();
  return diaSemana >= 1 && diaSemana <= 5;
}

/** TK-77 · RN-LEG-05 (art. 80): vencimiento a los 45 días hábiles del egreso. */
export function vencimientoCertificado(fechaEgreso: string): string {
  let restantes = 45;
  let actual = fechaEgreso;
  while (restantes > 0) {
    actual = sumarDias(actual, 1);
    if (esDiaHabil(actual)) restantes -= 1;
  }
  return actual;
}

/**
 * Días hábiles que quedan hasta el vencimiento (0 el día del vencimiento,
 * negativo si ya venció: -1 por cada hábil pasado).
 */
export function diasHabilesRestantes(hoy: string, vencimiento: string): number {
  if (hoy === vencimiento) return 0;
  if (hoy > vencimiento) {
    let pasados = 0;
    let actual = vencimiento;
    while (actual < hoy) {
      actual = sumarDias(actual, 1);
      if (esDiaHabil(actual)) pasados += 1;
    }
    return 0 - pasados;
  }
  let restantes = 0;
  let actual = hoy;
  while (actual < vencimiento) {
    actual = sumarDias(actual, 1);
    if (esDiaHabil(actual)) restantes += 1;
  }
  return restantes;
}
