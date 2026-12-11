import type { EmpleadoId } from "@/domain/shared/Ids";
import { DomainError } from "@/domain/shared/DomainError";
/**
 * M2.2 (UC-42 · RN-HOR-11 y RN-HOR-12): una carga de horas adicionales
 * identifica empleado, fecha y un solo modo — cantidad de minutos o tramo,
 * que puede cruzar medianoche con las mismas reglas de los tramos de horario —
 * con motivo obligatorio. Sin efecto monetario: la fórmula de pago se define
 * con M2.3/M4 y no se modela acá.
 */

export type ModoHorasAdicionales = "MINUTOS" | "TRAMO";

export type TramoHorasAdicionales = { readonly desde: number; readonly hasta: number };

export type HorasAdicionalesNuevas = {
  readonly empleadoId: EmpleadoId;
  readonly fecha: string;
  readonly modo: ModoHorasAdicionales;
  /** Minutos extra declarados; solo en modo MINUTOS (1 a 1440). */
  readonly minutos: number | null;
  /** Tramo trabajado; solo en modo TRAMO. `hasta <= desde` cruza medianoche. */
  readonly tramo: TramoHorasAdicionales | null;
  readonly motivo: string;
};

const regexFechaISO = /^\d{4}-\d{2}-\d{2}$/;

function esFechaISO(valor: string): boolean {
  if (!regexFechaISO.test(valor)) return false;
  const [anio = 0, mes = 1, dia = 1] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

/**
 * RN-HOR-11: valida la carga y la devuelve normalizada (motivo sin bordes).
 * La duplicación exacta (reintento o doble envío) y el solape de tramos de
 * una fecha los rechaza la base; el caso de uso traduce esos códigos.
 */
export function validarHorasAdicionales(datos: HorasAdicionalesNuevas): HorasAdicionalesNuevas {
  if (!esFechaISO(datos.fecha)) throw new DomainError("HOR-FECHA-INVALIDA", { fecha: datos.fecha });

  const motivo = datos.motivo.trim();
  if (motivo === "") throw new DomainError("HOR-MOTIVO-REQUERIDO");

  if (datos.modo === "MINUTOS") {
    if (datos.tramo !== null || datos.minutos === null) throw new DomainError("HOR-MODO-INVALIDO");
    const valido = Number.isInteger(datos.minutos) && datos.minutos >= 1 && datos.minutos <= 1440;
    if (!valido) throw new DomainError("HOR-MINUTOS-INVALIDOS", { minutos: datos.minutos });
  } else {
    if (datos.tramo === null || datos.minutos !== null) throw new DomainError("HOR-MODO-INVALIDO");
    const { desde, hasta } = datos.tramo;
    const valido = Number.isInteger(desde) && Number.isInteger(hasta)
      && desde >= 0 && desde <= 1439 && hasta >= 1 && hasta <= 1440 && desde !== hasta;
    if (!valido) throw new DomainError("HOR-TRAMO-INVALIDO", { desde, hasta });
  }

  return {
    ...datos,
    minutos: datos.modo === "MINUTOS" ? datos.minutos : null,
    tramo: datos.modo === "TRAMO" ? datos.tramo : null,
    motivo,
  };
}
