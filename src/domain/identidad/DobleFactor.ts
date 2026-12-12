/**
 * Reglas del doble factor con app autenticadora (TK-56, ADR 0019).
 * El factor verificado vive en el proveedor de identidad; acá quedan las
 * reglas puras sobre la sesión, los códigos de respaldo y los dispositivos
 * recordados (RN-AUT-17 a RN-AUT-22).
 */

export type EstadoSesionDobleFactor = "verificada" | "pendiente-2fa";

export interface EstadoDobleFactorDeSesion {
  readonly tieneDobleFactor: boolean;
  /** La sesión presentó el código de la app (`aal2` en el proveedor). */
  readonly esAal2: boolean;
  /** La sesión figura registrada por dispositivo recordado o por respaldo. */
  readonly sesionRegistrada: boolean;
}

/** RN-AUT-22: sin factor no hay pendiente; con factor, `aal2` o registro. */
export function estadoSesionDobleFactor(entrada: EstadoDobleFactorDeSesion): EstadoSesionDobleFactor {
  return sesionEstaVerificada(entrada) ? "verificada" : "pendiente-2fa";
}

export function sesionEstaVerificada(entrada: EstadoDobleFactorDeSesion): boolean {
  return !entrada.tieneDobleFactor || entrada.esAal2 || entrada.sesionRegistrada;
}

/** RN-AUT-18: diez códigos de respaldo, de un solo uso. */
export const CANTIDAD_CODIGOS_RESPALDO = 10;

/** Doce letras o dígitos, en grupos de cuatro: `ABCD-1234-EFGH`. */
export function normalizarCodigoRespaldo(codigo: string): string {
  return codigo.replace(/[\s-]+/g, "").toUpperCase();
}

export function esCodigoRespaldoValido(codigo: string): boolean {
  return /^[A-Z0-9]{12}$/.test(normalizarCodigoRespaldo(codigo));
}

/** El código de la app son seis dígitos; los espacios al escribirlo se toleran. */
export function esCodigoDeAppValido(codigo: string): boolean {
  return /^\d{6}$/.test(codigo.replace(/\s+/g, ""));
}

/** RN-AUT-19: el dispositivo recordado dura 30 días. */
export const DURACION_DISPOSITIVO_DIAS = 30;

export function vencimientoDispositivo(desde: Date): Date {
  const vencimiento = new Date(desde);
  vencimiento.setUTCDate(vencimiento.getUTCDate() + DURACION_DISPOSITIVO_DIAS);
  return vencimiento;
}

export interface VigenciaDispositivo {
  readonly expiraEn: Date | string;
  readonly revocadoEn?: Date | string | null;
}

export function dispositivoEstaVigente(dispositivo: VigenciaDispositivo, ahora: Date): boolean {
  if (dispositivo.revocadoEn) return false;
  return new Date(dispositivo.expiraEn).getTime() > ahora.getTime();
}
