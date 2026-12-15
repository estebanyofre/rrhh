/**
 * Conversores de fechas y meses para los controles de la interfaz (ADR 0008):
 * la persona ve e ingresa DD/MM/AAAA o «Marzo 2027»; el formulario entrega ISO.
 */

export const MESES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

const dosDigitos = (valor: number) => String(valor).padStart(2, "0");

/** Indica si el texto es una fecha calendario ISO real (`YYYY-MM-DD`). */
export function fechaISOValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

/** Convierte una fecha ISO real a `DD/MM/AAAA`; vacío si el ISO no es válido. */
export function fechaATexto(iso: string): string {
  if (!fechaISOValida(iso)) return "";
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** Convierte `DD/MM/AAAA` a ISO; vacío si no es una fecha real. */
export function textoAFechaISO(texto: string): string {
  const coincidencia = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!coincidencia) return "";
  const [, dia, mes, anio] = coincidencia;
  const iso = `${anio}-${mes}-${dia}`;
  return fechaISOValida(iso) ? iso : "";
}

/** Enmascara dígitos sueltos como DD/MM/AAAA mientras se escribe. */
export function enmascararFecha(texto: string): string {
  const digitos = texto.replace(/\D/g, "").slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

/**
 * Normaliza lo que llega al campo: dígitos con máscara, una fecha pegada con
 * separadores incompletos (`8/9/2026`) o un ISO pegado (`2026-09-08`).
 */
export function normalizarEntradaFecha(texto: string): string {
  const limpio = texto.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
    return `${limpio.slice(8, 10)}/${limpio.slice(5, 7)}/${limpio.slice(0, 4)}`;
  }
  const flexible = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(limpio);
  if (flexible) {
    return `${flexible[1]!.padStart(2, "0")}/${flexible[2]!.padStart(2, "0")}/${flexible[3]}`;
  }
  return enmascararFecha(texto);
}

/** Hoy en ISO en la zona horaria de Argentina. */
export function hoyISO(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}

/** Indica si el texto es un mes ISO `YYYY-MM`. */
export function mesISOValido(valor: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(valor);
}

/** Convierte `YYYY-MM` a «Marzo 2027»; vacío si el mes no es válido. */
export function mesATexto(valor: string): string {
  if (!mesISOValido(valor)) return "";
  const anio = valor.slice(0, 4);
  const mes = Number(valor.slice(5, 7));
  return `${MESES_ES[mes - 1]} ${anio}`;
}

/** Nombre del mes en minúscula para etiquetas accesibles («15 de septiembre de 2026»). */
export function mesEnMinuscula(mes: number): string {
  return MESES_ES[mes - 1]!.toLowerCase();
}

/** Arma `YYYY-MM` para un año y mes (1 a 12). */
export function mesISO(anio: number, mes: number): string {
  return `${String(anio).padStart(4, "0")}-${dosDigitos(mes)}`;
}
