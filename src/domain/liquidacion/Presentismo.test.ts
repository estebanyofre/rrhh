import { describe, expect, it } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import {
  calcularPresentismo, decisionConservada, validarConfiguracionPresentismo,
  type ConfiguracionPresentismo, type PropuestaPresentismo,
} from "./Presentismo";

const config = (datos: Partial<ConfiguracionPresentismo> = {}): ConfiguracionPresentismo => ({
  categoriaId: 3, forma: "FIJO", base: "SALARIO_BASICO",
  tasa: null, montoCentavos: 100_000, vigenteDesde: "2099-01-01", ...datos,
});

/** RN-LIQ-38: monto fijo o porcentaje sobre salario básico o bruto. */
describe("configuración de presentismo (UC-45 · RN-LIQ-38)", () => {
  it("acepta fijo sobre básico y porcentaje sobre bruto", () => {
    expect(validarConfiguracionPresentismo(config())).toMatchObject({ forma: "FIJO", montoCentavos: 100_000 });
    expect(validarConfiguracionPresentismo(config({
      forma: "PORCENTAJE", base: "BRUTO_SIN_FALTAS", tasa: 5000, montoCentavos: null,
    }))).toMatchObject({ forma: "PORCENTAJE", base: "BRUTO_SIN_FALTAS", tasa: 5000 });
  });

  it("rechaza forma fija sin monto y porcentaje sin tasa", () => {
    expect(() => validarConfiguracionPresentismo(config({ forma: "FIJO", montoCentavos: 0 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionPresentismo(config({ forma: "PORCENTAJE", tasa: null })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionPresentismo(config({ forma: "PORCENTAJE", tasa: 1000000 })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
  });

  it("exige una base conocida y vigencia de primer día de mes", () => {
    expect(() => validarConfiguracionPresentismo(config({ base: "BRUTO_CON_FALTAS" as ConfiguracionPresentismo["base"] })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionPresentismo(config({ vigenteDesde: "2099-01-15" })))
      .toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VIGENCIA-INVALIDA" }));
  });
});

/**
 * RN-LIQ-40: la injustificada elimina todo; la justificada o pendiente
 * prorratea por días trabajados sobre días programados.
 */
describe("importe de la propuesta (UC-46 · RN-LIQ-40)", () => {
  const datos = {
    configuracion: config(),
    faltas: { injustificadas: 0, otras: 0 },
    diasProgramados: 30,
    salarioBasicoCentavos: 1_000_000,
    brutoSinFaltasCentavos: 1_000_000,
  };

  it("monto fijo completo sin faltas", () => {
    expect(calcularPresentismo(datos)).toMatchObject({ importeCentavos: 100_000, diasTrabajados: 30 });
  });

  it("una falta injustificada elimina todo el presentismo", () => {
    expect(calcularPresentismo({ ...datos, faltas: { injustificadas: 1, otras: 0 } }).importeCentavos).toBe(0);
  });

  it("falta justificada o pendiente prorratea por trabajados sobre programados", () => {
    const propuesta = calcularPresentismo({ ...datos, faltas: { injustificadas: 0, otras: 3 } });
    // 100.000 × 27/30 = 90.000 (half-up).
    expect(propuesta.importeCentavos).toBe(90_000);
    expect(propuesta.diasTrabajados).toBe(27);
  });

  it("porcentaje sobre el bruto sin faltas con prorrateo", () => {
    const propuesta = calcularPresentismo({
      ...datos,
      configuracion: config({ forma: "PORCENTAJE", base: "BRUTO_SIN_FALTAS", tasa: 5000, montoCentavos: null }),
      brutoSinFaltasCentavos: 1_100_000,
      faltas: { injustificadas: 0, otras: 5 },
    });
    // 5 % de 1.100.000 = 55.000; × 25/30 = 45.833,33 → 45.833 (half-up).
    expect(propuesta.importeCentavos).toBe(45_833);
  });

  it("porcentaje sobre el salario básico usa el básico, no el bruto", () => {
    const propuesta = calcularPresentismo({
      ...datos,
      configuracion: config({ forma: "PORCENTAJE", base: "SALARIO_BASICO", tasa: 5000, montoCentavos: null }),
      salarioBasicoCentavos: 1_000_000,
      brutoSinFaltasCentavos: 1_500_000,
    });
    expect(propuesta.importeCentavos).toBe(50_000);
  });

  it("sin jornadas programadas el importe es cero (ingreso o baja cubre el mes)", () => {
    expect(calcularPresentismo({ ...datos, diasProgramados: 0 })).toMatchObject({
      importeCentavos: 0, diasTrabajados: 0, forma: "FIJO", base: "SALARIO_BASICO",
      montoCentavos: 100_000, vigenciaUsada: "2099-01-01",
    });
  });

  it("sin configuración vigente no hay propuesta", () => {
    expect(calcularPresentismo({ ...datos, configuracion: null }).importeCentavos).toBe(0);
  });

  it("valida los días de entrada", () => {
    expect(() => calcularPresentismo({ ...datos, diasProgramados: -1 })).toThrow(DomainError);
    expect(() => calcularPresentismo({
      ...datos, faltas: { injustificadas: 0, otras: 31 },
    })).toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
  });
});

/** RN-LIQ-41: conserva la decisión salvo que cambien datos relevantes. */
describe("conservación de la decisión al recalcular (RN-LIQ-41)", () => {
  const propuesta = (datos: Partial<PropuestaPresentismo> = {}): PropuestaPresentismo => ({
    forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: 100_000,
    vigenciaUsada: "2099-01-01", faltasInjustificadas: 0, faltasJustificadas: 0,
    diasProgramados: 30, diasTrabajados: 30, importeCentavos: 100_000, ...datos,
  });
  const previa = (estado: string, datos: Partial<PropuestaPresentismo> = {}) => ({
    estado, importeCentavos: 100_000, vigenciaUsada: "2099-01-01",
    forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: 100_000, ...datos,
  });

  it("conserva Aplicado y Descartado si la propuesta no cambia", () => {
    expect(decisionConservada(previa("APLICADO"), propuesta())).toEqual({ estado: "APLICADO", avisado: false });
    expect(decisionConservada(previa("DESCARTADO"), propuesta())).toEqual({ estado: "DESCARTADO", avisado: false });
  });

  it("vuelve a pendiente con aviso si cambia el importe", () => {
    expect(decisionConservada(previa("APLICADO"), propuesta({ importeCentavos: 90_000 })))
      .toEqual({ estado: "PENDIENTE", avisado: true });
  });

  it("vuelve a pendiente con aviso si cambia la regla vigente", () => {
    expect(decisionConservada(previa("APLICADO"), propuesta({ vigenciaUsada: "2099-02-01" })))
      .toEqual({ estado: "PENDIENTE", avisado: true });
  });

  it("una propuesta ya pendiente sigue pendiente sin aviso", () => {
    expect(decisionConservada(previa("PENDIENTE"), propuesta({ importeCentavos: 90_000 })))
      .toEqual({ estado: "PENDIENTE", avisado: false });
  });
});
