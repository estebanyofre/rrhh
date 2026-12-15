import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import type { PlanillaVista } from "@/application/liquidacion/PlanillaVista";
import { crearExcelPlanilla, filasDiasEspeciales, filasHorasExtra } from "./ExcelPlanilla";

type Linea = PlanillaVista["lineas"][number];
type Detalle = Linea["detalles"][number];

const detalle = (datos: Partial<Detalle>): Detalle => ({
  id: 1, tipo: "BONIFICACION", descripcion: "", importe: 0,
  base: null, tasa: null, etapa: "BRUTO", reglaBase: "BRUTO_SIN_FALTAS",
  forma: "FIJO", vigenciaUsada: "2026-12-01", orden: 1,
  ...datos,
});

const linea = (detalles: Detalle[]): Linea => ({
  id: 10, empleadoId: 7, nombre: "Ana Paz", legajo: "00007", unidadId: 3, unidad: "Operaciones",
  categoria: "Administrativo", rd: 100, mt: 0, neto: 1000, netoRd: 1000, monotributo: 0,
  bruta: 1000, faltas: 0, aportes: 0, contribuciones: 0, ajustes: 0, costo: 1000,
  estado: "OK", alertas: [], presentismo: null, detalles,
});

const planilla = (lineas: Linea[]): PlanillaVista => ({
  periodoId: 5, planillaId: 9, anio: 2026, mes: 12, estado: "ENVIADA_A_FINANZAS",
  motivoDevolucion: null, pagadaEn: null, neto: 1000, netoRd: 1000, monotributo: 0, costo: 1000,
  empleados: lineas.length, bloqueadas: 0, advertencias: 0, presentismosPendientes: 0, lineas,
});

const textoDelLibro = (archivo: Uint8Array): string =>
  Object.values(unzipSync(archivo)).map((contenido) => strFromU8(contenido)).join("\n");

describe("TK-67 · Excel de planilla: hoja de horas extra", () => {
  it("TK-67: las filas salen solo de los detalles de horas extra (etapa bruto), con unidad, legajo e importe", () => {
    const vista = planilla([linea([
      detalle({ descripcion: "Jubilación", importe: 100, tipo: "APORTE", etapa: null }),
      detalle({ descripcion: "Horas extra hábiles (2 h al 50 % · valor hora $ 960,00)", importe: 2880 }),
      detalle({ descripcion: "Horas extra manual", importe: 50, etapa: null }),
      detalle({ descripcion: "Recargo por horas extra sábado (1 h al 100 % · valor hora $ 960,00)", importe: 1920 }),
    ])]);
    expect(filasHorasExtra(vista)).toEqual([
      {
        unidad: "Operaciones", legajo: "00007", empleado: "Ana Paz",
        descripcion: "Horas extra hábiles (2 h al 50 % · valor hora $ 960,00)", importe: 2880,
      },
      {
        unidad: "Operaciones", legajo: "00007", empleado: "Ana Paz",
        descripcion: "Recargo por horas extra sábado (1 h al 100 % · valor hora $ 960,00)", importe: 1920,
      },
    ]);
  });

  it("TK-67: con horas extra agrega la hoja separada y conserva Totales y la hoja de la unidad", async () => {
    const vista = planilla([linea([
      detalle({ descripcion: "Horas extra hábiles (2 h al 50 % · valor hora $ 960,00)", importe: 2880 }),
    ])]);
    const texto = textoDelLibro(await crearExcelPlanilla({ planilla: vista, pagos: null }));
    expect(texto).toContain('name="Horas extra"');
    expect(texto).toContain('name="Totales"');
    expect(texto).toContain("Horas extra hábiles (2 h al 50 % · valor hora $ 960,00)");
  });

  it("TK-67: sin horas extra el export queda como antes, sin la hoja nueva", async () => {
    const vista = planilla([linea([
      detalle({ descripcion: "Jubilación", importe: 100, tipo: "APORTE", etapa: null }),
    ])]);
    const texto = textoDelLibro(await crearExcelPlanilla({ planilla: vista, pagos: null }));
    expect(texto).toContain('name="Totales"');
    expect(texto).not.toContain('name="Horas extra"');
  });
});

describe("TK-103 · Excel de planilla: hoja de días especiales", () => {
  it("TK-103 · UC-30: las filas salen de los cuatro casos (etapa bruto), sin ajustes manuales con el mismo texto", () => {
    const vista = planilla([linea([
      detalle({ descripcion: "Adicional por feriado trabajado (8 h al 100 % · valor hora $ 5.000,00)", importe: 4000 }),
      detalle({ descripcion: "Feriado nacional no trabajado (8 h al 100 % · valor hora $ 5.000,00)", importe: 4000 }),
      detalle({ descripcion: "Adicional por día no laborable trabajado (4 h al 50 % · valor hora $ 5.000,00)", importe: 1000 }),
      detalle({ descripcion: "Día no laborable pago no trabajado (8 h al 100 % · valor hora $ 5.000,00)", importe: 4000 }),
      detalle({ descripcion: "Adicional por feriado trabajado manual", importe: 50, etapa: null }),
      detalle({ descripcion: "Horas extra hábiles (2 h al 50 % · valor hora $ 5.000,00)", importe: 5000 }),
    ])]);
    expect(filasDiasEspeciales(vista).map((fila) => fila.descripcion)).toEqual([
      "Adicional por feriado trabajado (8 h al 100 % · valor hora $ 5.000,00)",
      "Feriado nacional no trabajado (8 h al 100 % · valor hora $ 5.000,00)",
      "Adicional por día no laborable trabajado (4 h al 50 % · valor hora $ 5.000,00)",
      "Día no laborable pago no trabajado (8 h al 100 % · valor hora $ 5.000,00)",
    ]);
    expect(filasDiasEspeciales(vista)[0]).toMatchObject({
      unidad: "Operaciones", legajo: "00007", empleado: "Ana Paz", importe: 4000,
    });
  });

  it("TK-103 · UC-30: con días especiales agrega la hoja separada y conserva las demás", async () => {
    const vista = planilla([linea([
      detalle({ descripcion: "Adicional por feriado trabajado (8 h al 100 % · valor hora $ 5.000,00)", importe: 4000 }),
    ])]);
    const texto = textoDelLibro(await crearExcelPlanilla({ planilla: vista, pagos: null }));
    expect(texto).toContain('name="Días especiales"');
    expect(texto).toContain('name="Totales"');
    expect(texto).not.toContain('name="Horas extra"');
    expect(texto).toContain("Adicional por feriado trabajado (8 h al 100 % · valor hora $ 5.000,00)");
  });

  it("TK-103 · UC-30: sin días especiales el export no agrega la hoja", async () => {
    const vista = planilla([linea([
      detalle({ descripcion: "Jubilación", importe: 100, tipo: "APORTE", etapa: null }),
    ])]);
    const texto = textoDelLibro(await crearExcelPlanilla({ planilla: vista, pagos: null }));
    expect(texto).toContain('name="Totales"');
    expect(texto).not.toContain('name="Días especiales"');
  });
});
