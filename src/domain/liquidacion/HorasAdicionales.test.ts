import { describe, expect, it } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { validarHorasAdicionales, type HorasAdicionalesNuevas } from "./HorasAdicionales";

const base = (): HorasAdicionalesNuevas => ({
  empleadoId: idDe<"Empleado">(7),
  fecha: "2026-12-15",
  modo: "MINUTOS",
  minutos: 120,
  tramo: null,
  motivo: "Cobertura de ausencia",
});

describe("validar horas adicionales", () => {
  it("RN-HOR-11: acepta una carga en minutos y la devuelve normalizada", () => {
    expect(validarHorasAdicionales(base())).toEqual(base());
  });

  it("RN-HOR-11: acepta una carga por tramo, incluso si cruza medianoche", () => {
    const porTramo: HorasAdicionalesNuevas = {
      empleadoId: idDe<"Empleado">(7), fecha: "2026-12-15", modo: "TRAMO",
      minutos: null, tramo: { desde: 1260, hasta: 300 }, motivo: "Turno extra nocturno",
    };
    expect(validarHorasAdicionales(porTramo)).toEqual(porTramo);
  });

  it.each([0, -60, 1441, 90.5, Number.NaN])("RN-HOR-11: rechaza la cantidad de minutos inválida %s", (minutos) => {
    expect(() => validarHorasAdicionales({ ...base(), minutos }))
      .toThrow(expect.objectContaining({ codigo: "HOR-MINUTOS-INVALIDOS" }));
  });

  it.each([
    { desde: 1260, hasta: 1260 },
    { desde: 1440, hasta: 300 },
    { desde: 540, hasta: 1441 },
    { desde: -30, hasta: 600 },
  ])("RN-HOR-11: rechaza el tramo inválido %j", (tramo) => {
    expect(() => validarHorasAdicionales({ ...base(), modo: "TRAMO", minutos: null, tramo }))
      .toThrow(expect.objectContaining({ codigo: "HOR-TRAMO-INVALIDO" }));
  });

  it("RN-HOR-11: el modo minutos no lleva tramo y el modo tramo no lleva minutos", () => {
    expect(() => validarHorasAdicionales({ ...base(), minutos: null }))
      .toThrow(expect.objectContaining({ codigo: "HOR-MODO-INVALIDO" }));
    expect(() => validarHorasAdicionales({ ...base(), modo: "TRAMO", minutos: 60, tramo: { desde: 540, hasta: 720 } }))
      .toThrow(expect.objectContaining({ codigo: "HOR-MODO-INVALIDO" }));
  });

  it.each(["15/12/2026", "", "2026-02-30"])("RN-HOR-11: rechaza la fecha inválida %s", (fecha) => {
    expect(() => validarHorasAdicionales({ ...base(), fecha }))
      .toThrow(expect.objectContaining({ codigo: "HOR-FECHA-INVALIDA" }));
  });

  it.each(["", "   "])("RN-HOR-12: rechaza el motivo vacío", (motivo) => {
    expect(() => validarHorasAdicionales({ ...base(), motivo }))
      .toThrow(expect.objectContaining({ codigo: "HOR-MOTIVO-REQUERIDO" }));
  });

  it("RN-HOR-11: recorta los espacios del motivo al normalizar", () => {
    expect(validarHorasAdicionales({ ...base(), motivo: "  Cobertura  " }).motivo).toBe("Cobertura");
  });
});
