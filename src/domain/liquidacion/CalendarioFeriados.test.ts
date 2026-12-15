import { describe, expect, it } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import {
  esFeriadoNacionalEn,
  estadoConfirmacionDe,
  segmentosDeTramoEfectivo,
  minutosEfectivosTotales,
  tipoCalendarioEn,
  validarConfirmacionFeriado,
  validarDiaCalendario,
  type ConfirmacionFeriadoNueva,
  type DiaCalendarioNuevo,
} from "./CalendarioFeriados";

const dia = (cambios: Partial<DiaCalendarioNuevo> = {}): DiaCalendarioNuevo => ({
  fecha: "2026-12-25",
  nombre: "  Navidad  ",
  tipo: "FERIADO_NACIONAL",
  ...cambios,
});

const confirmacion = (cambios: Partial<ConfirmacionFeriadoNueva> = {}): ConfirmacionFeriadoNueva => ({
  empleadoId: idDe<"Empleado">(7),
  calendarioId: 3,
  tramos: [{ desde: 480, hasta: 720 }],
  motivo: "  Trabajó el turno mañana  ",
  ...cambios,
});

/** TK-68 · RN-LIQ-47 (UC-75): el calendario por empresa guarda fecha, nombre y tipo. */
describe("TK-68 · RN-LIQ-47: día de calendario por empresa", () => {
  it("acepta un feriado nacional y recorta el nombre", () => {
    expect(validarDiaCalendario(dia())).toEqual({
      fecha: "2026-12-25",
      nombre: "Navidad",
      tipo: "FERIADO_NACIONAL",
      pagaSiNoTrabaja: false,
    });
  });

  it("acepta un día no laborable", () => {
    expect(validarDiaCalendario(dia({ tipo: "DIA_NO_LABORABLE", nombre: "Feriado puente" })).tipo)
      .toBe("DIA_NO_LABORABLE");
  });

  /** TK-103 · RN-LIQ-54: la marca paga-si-no-trabaja solo puede valer en un día no laborable. */
  it("un día no laborable acepta la marca paga-si-no-trabaja y por defecto vale false", () => {
    expect(validarDiaCalendario(dia({ tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: true })).pagaSiNoTrabaja)
      .toBe(true);
    expect(validarDiaCalendario(dia({ tipo: "DIA_NO_LABORABLE" })).pagaSiNoTrabaja).toBe(false);
  });

  it("un feriado nacional con la marca paga-si-no-trabaja se rechaza", () => {
    expect(() => validarDiaCalendario(dia({ pagaSiNoTrabaja: true })))
      .toThrow(expect.objectContaining({ codigo: "FER-CALENDARIO-PAGA-INVALIDA" }));
  });

  it("sin nombre no hay día de calendario", () => {
    expect(() => validarDiaCalendario(dia({ nombre: "   " })))
      .toThrow(expect.objectContaining({ codigo: "FER-CALENDARIO-NOMBRE-REQUERIDO" }));
  });

  it("la fecha debe ser calendario ISO real, no DD/MM/YYYY ni un 30 de febrero", () => {
    expect(() => validarDiaCalendario(dia({ fecha: "25/12/2026" })))
      .toThrow(expect.objectContaining({ codigo: "FER-CALENDARIO-FECHA-INVALIDA" }));
    expect(() => validarDiaCalendario(dia({ fecha: "2026-02-30" })))
      .toThrow(expect.objectContaining({ codigo: "FER-CALENDARIO-FECHA-INVALIDA" }));
  });

  it("un tipo distinto de feriado nacional o día no laborable se rechaza", () => {
    expect(() => validarDiaCalendario(dia({ tipo: "PUENTE" as DiaCalendarioNuevo["tipo"] })))
      .toThrow(expect.objectContaining({ codigo: "FER-CALENDARIO-TIPO-INVALIDO" }));
  });
});

/** TK-68 · RN-LIQ-48 (UC-76): tramos efectivos confirmados, con motivo y sin solapes. */
describe("TK-68 · RN-LIQ-48: confirmación de tramos efectivos", () => {
  it("acepta los tramos trabajados, los ordena por desde y recorta el motivo", () => {
    const validada = validarConfirmacionFeriado(confirmacion({
      tramos: [{ desde: 780, hasta: 1020 }, { desde: 480, hasta: 720 }],
    }));
    expect(validada.tramos).toEqual([{ desde: 480, hasta: 720 }, { desde: 780, hasta: 1020 }]);
    expect(validada.motivo).toBe("Trabajó el turno mañana");
    expect(minutosEfectivosTotales(validada.tramos)).toBe(480);
  });

  it("confirmar sin tramos es válido y distinto de no confirmar: es «no trabajó»", () => {
    const validada = validarConfirmacionFeriado(confirmacion({ tramos: [] }));
    expect(validada.tramos).toEqual([]);
    expect(estadoConfirmacionDe(validada.tramos)).toBe("CONFIRMADA_SIN_TRABAJO");
  });

  it("contrato TK-68: el tramo 22:00–04:00 no es entero del feriado; tras medianoche pertenece a la fecha siguiente", () => {
    // Los tramos confirmados se anclan a la fecha del feriado, pero al
    // atribuirlos por fecha calendario solo [1320,1440) cae en el feriado;
    // [0,240) es trabajo del día siguiente y no toma su recargo salvo que
    // ese día también sea feriado nacional. Quien liquida reparte así.
    expect(segmentosDeTramoEfectivo({ desde: 1320, hasta: 240 })).toEqual([
      { inicio: 1320, fin: 1440 },
      { inicio: 0, fin: 240 },
    ]);
    expect(segmentosDeTramoEfectivo({ desde: 480, hasta: 720 })).toEqual([{ inicio: 480, fin: 720 }]);
  });

  it("el turno 22:00–04:00 que entra en el feriado suma sus 360 minutos cruzando medianoche", () => {
    const validada = validarConfirmacionFeriado(confirmacion({ tramos: [{ desde: 1320, hasta: 240 }] }));
    expect(minutosEfectivosTotales(validada.tramos)).toBe(360);
    expect(estadoConfirmacionDe(validada.tramos)).toBe("CONFIRMADA_CON_TRABAJO");
  });

  it("sin confirmación el estado es SIN_CONFIRMAR y sin minutos", () => {
    expect(estadoConfirmacionDe(null)).toBe("SIN_CONFIRMAR");
    expect(minutosEfectivosTotales([])).toBe(0);
  });

  it("el motivo es obligatorio también al corregir", () => {
    expect(() => validarConfirmacionFeriado(confirmacion({ motivo: "  " })))
      .toThrow(expect.objectContaining({ codigo: "FER-CONFIRMACION-MOTIVO-REQUERIDO" }));
  });

  it("un tramo vacío o fuera del día se rechaza", () => {
    expect(() => validarConfirmacionFeriado(confirmacion({ tramos: [{ desde: 480, hasta: 480 }] })))
      .toThrow(expect.objectContaining({ codigo: "FER-CONFIRMACION-TRAMO-INVALIDO" }));
    expect(() => validarConfirmacionFeriado(confirmacion({ tramos: [{ from: 0 } as never] })))
      .toThrow(expect.objectContaining({ codigo: "FER-CONFIRMACION-TRAMO-INVALIDO" }));
    expect(() => validarConfirmacionFeriado(confirmacion({ tramos: [{ desde: 1440, hasta: 100 }] })))
      .toThrow(expect.objectContaining({ codigo: "FER-CONFIRMACION-TRAMO-INVALIDO" }));
    expect(() => validarConfirmacionFeriado(confirmacion({ tramos: [{ desde: 480.5, hasta: 720 }] })))
      .toThrow(expect.objectContaining({ codigo: "FER-CONFIRMACION-TRAMO-INVALIDO" }));
  });

  it("dos tramos solapados se rechazan, también si el solape viene del cruce de medianoche", () => {
    expect(() => validarConfirmacionFeriado(confirmacion({
      tramos: [{ desde: 480, hasta: 720 }, { desde: 700, hasta: 900 }],
    }))).toThrow(expect.objectContaining({ codigo: "FER-CONFIRMACION-TRAMO-SOLAPADO" }));
    // 22:00–04:00 ocupa [1320,1440) y [0,240): choca con 01:00–03:00 del mismo día de calendario.
    expect(() => validarConfirmacionFeriado(confirmacion({
      tramos: [{ desde: 1320, hasta: 240 }, { desde: 60, hasta: 180 }],
    }))).toThrow(expect.objectContaining({ codigo: "FER-CONFIRMACION-TRAMO-SOLAPADO" }));
    // Pero tramos contiguos no se solapan.
    expect(() => validarConfirmacionFeriado(confirmacion({
      tramos: [{ desde: 480, hasta: 720 }, { desde: 720, hasta: 900 }],
    }))).not.toThrow();
  });
});

/**
 * Contrato de consumo (TK-68): quien liquida resuelve el tipo de una fecha
 * desde el calendario ya cargado, sin tocar la base ni asumir el horario.
 */
describe("TK-68 · consumo del calendario por fecha", () => {
  const calendario = [
    { fecha: "2026-12-25", nombre: "Navidad", tipo: "FERIADO_NACIONAL" as const },
    { fecha: "2026-12-24", nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE" as const },
  ];

  it("devuelve el tipo de la fecha y undefined si no está en el calendario", () => {
    expect(tipoCalendarioEn(calendario, "2026-12-25")).toBe("FERIADO_NACIONAL");
    expect(tipoCalendarioEn(calendario, "2026-12-24")).toBe("DIA_NO_LABORABLE");
    expect(tipoCalendarioEn(calendario, "2026-12-26")).toBeUndefined();
  });

  it("solo el feriado nacional cuenta como feriado nacional a efectos de confirmación", () => {
    expect(esFeriadoNacionalEn(calendario, "2026-12-25")).toBe(true);
    expect(esFeriadoNacionalEn(calendario, "2026-12-24")).toBe(false);
    expect(esFeriadoNacionalEn(calendario, "2026-12-26")).toBe(false);
  });
});
