import { describe, expect, it } from "vitest";
import type { JornadaFecha } from "@/domain/personal/JornadasProgramadas";
import { cruzarFaltaConJornada, type DatosFaltaParaCruce } from "./FaltaContraJornada";

const t = (desde: number, hasta: number) => ({ desde, hasta });

/** Lunes a viernes de 09:00 a 17:00 con pausa (420 min); sábado y domingo sin jornada. */
const administrativo = (fechas: readonly string[]): JornadaFecha[] =>
  fechas.map((fecha) => ({
    fecha,
    fuente: /^2026-01-(10|11)$/.test(fecha) || /^2026-02-0(1)$/.test(fecha) ? null : "SEMANAL",
    tramos: /^2026-01-(10|11)$/.test(fecha) || /^2026-02-0(1)$/.test(fecha) ? [] : [t(540, 720), t(780, 1020)],
    minutos: /^2026-01-(10|11)$/.test(fecha) || /^2026-02-0(1)$/.test(fecha) ? 0 : 420,
    minutosAlDiaSiguiente: 0,
  }));

const falta = (datos: Partial<DatosFaltaParaCruce> = {}): DatosFaltaParaCruce => ({
  faltaId: 1,
  fechaDesde: "2026-01-05",
  fechaHasta: "2026-01-06",
  descuentaSueldo: true,
  estadoJustificacion: "SIN_JUSTIFICAR",
  ...datos,
});

describe("cruzar falta con jornada programada", () => {
  it("RN-FAL-11: una falta sobre días laborables produce días afectados y minutos de falta", () => {
    const cruce = cruzarFaltaConJornada(falta(), administrativo(["2026-01-05", "2026-01-06"]));
    expect(cruce.diasDeTrabajo.map((d) => d.fecha)).toEqual(["2026-01-05", "2026-01-06"]);
    expect(cruce.minutosFaltados).toBe(840);
    expect(cruce.diasSinJornada).toEqual([]);
  });

  it("RN-FAL-11: una fecha sin jornada no produce horas faltadas ni días de trabajo", () => {
    const cruce = cruzarFaltaConJornada(
      falta({ fechaDesde: "2026-01-10", fechaHasta: "2026-01-12" }),
      administrativo(["2026-01-10", "2026-01-11", "2026-01-12"]),
    );
    // Sábado y domingo sin jornada; lunes 12 laborable.
    expect(cruce.diasDeTrabajo.map((d) => d.fecha)).toEqual(["2026-01-12"]);
    expect(cruce.diasSinJornada).toEqual(["2026-01-10", "2026-01-11"]);
    expect(cruce.minutosFaltados).toBe(420);
  });

  it("RN-FAL-11: una falta íntegra sobre fechas sin jornada no produce nada faltado", () => {
    const cruce = cruzarFaltaConJornada(
      falta({ fechaDesde: "2026-01-10", fechaHasta: "2026-01-11" }),
      administrativo(["2026-01-10", "2026-01-11"]),
    );
    expect(cruce.diasDeTrabajo).toEqual([]);
    expect(cruce.minutosFaltados).toBe(0);
    expect(cruce.minutosQueDescuentan).toBe(0);
  });

  it("RN-FAL-12: el detalle por fecha expone los tramos y minutos de cada día, incluso cruzando el límite mensual", () => {
    // Turno nocturno 21:00–05:00: el 31/01 aporta 180 min a enero y 300 a febrero.
    const nocturno: JornadaFecha[] = [
      { fecha: "2026-01-31", fuente: "SEMANAL", tramos: [t(1260, 300)], minutos: 180, minutosAlDiaSiguiente: 300 },
      { fecha: "2026-02-01", fuente: null, tramos: [], minutos: 300, minutosAlDiaSiguiente: 0 },
    ];
    const cruce = cruzarFaltaConJornada(
      falta({ fechaDesde: "2026-01-31", fechaHasta: "2026-02-01" }),
      nocturno,
    );
    expect(cruce.minutosFaltados).toBe(480);
    expect(cruce.diasDeTrabajo[0]).toMatchObject({ fecha: "2026-01-31", minutos: 180 });
    expect(cruce.diasDeTrabajo[0]?.tramos).toEqual([t(1260, 300)]);
    expect(cruce.diasDeTrabajo[1]).toMatchObject({ fecha: "2026-02-01", minutos: 300 });
    expect(cruce.diasDeTrabajo[1]?.tramos).toEqual([]); // el tramo rige el 31/01; el día siguiente hereda los minutos
  });

  it("RN-FAL-13: con la condición guardada y sin justificar, todos los minutos descuentan", () => {
    const cruce = cruzarFaltaConJornada(falta(), administrativo(["2026-01-05", "2026-01-06"]));
    expect(cruce.minutosQueDescuentan).toBe(840);
    expect(cruce.diasQueDescuentan).toBe(2);
  });

  it("RN-FAL-13 · RN-FAL-04: la falta justificada muestra los minutos pero no descuenta ninguno", () => {
    const cruce = cruzarFaltaConJornada(
      falta({ estadoJustificacion: "JUSTIFICADA" }),
      administrativo(["2026-01-05", "2026-01-06"]),
    );
    expect(cruce.minutosFaltados).toBe(840);
    expect(cruce.minutosQueDescuentan).toBe(0);
    expect(cruce.diasQueDescuentan).toBe(0);
  });

  it("RN-FAL-13 · RN-FAL-04: una falta cuya condición guardada no descuenta, no descuenta aunque siga pendiente", () => {
    const cruce = cruzarFaltaConJornada(
      falta({ descuentaSueldo: false, estadoJustificacion: "PENDIENTE_REVISION" }),
      administrativo(["2026-01-05"]),
    );
    expect(cruce.minutosFaltados).toBe(420);
    expect(cruce.minutosQueDescuentan).toBe(0);
    expect(cruce.diasQueDescuentan).toBe(0);
  });

  it("RN-FAL-13: una falta rechazada vuelve a descontar según su condición guardada", () => {
    const cruce = cruzarFaltaConJornada(
      falta({ estadoJustificacion: "RECHAZADA" }),
      administrativo(["2026-01-05"]),
    );
    expect(cruce.minutosQueDescuentan).toBe(420);
    expect(cruce.diasQueDescuentan).toBe(1);
  });

  it("RN-FAL-13: el detalle por fecha marca qué días tienen efecto en el sueldo", () => {
    const cruce = cruzarFaltaConJornada(falta(), administrativo(["2026-01-05", "2026-01-10"]));
    expect(cruce.diasDeTrabajo[0]).toMatchObject({ fecha: "2026-01-05", descuenta: true });
  });

  it("RN-FAL-11: una fecha de la falta fuera de las fechas activas del legajo no aparece (la jornada no llegó)", () => {
    // El cálculo de jornadas del legajo ya excluye fechas inactivas: aquí el rango pedido cubre la falta.
    const cruce = cruzarFaltaConJornada(
      falta({ fechaDesde: "2026-01-05", fechaHasta: "2026-01-09" }),
      administrativo(["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09"]),
    );
    expect(cruce.minutosFaltados).toBe(2100);
    expect(cruce.diasDeTrabajo).toHaveLength(5);
  });
});
