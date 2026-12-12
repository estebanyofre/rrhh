import { describe, expect, it } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import {
  calcularPresentismo, decisionConservada, requiereRevisionPresentismo,
  validarConfiguracionPresentismo,
  type ConfiguracionPresentismo, type PropuestaPresentismo,
} from "./Presentismo";

const config = (datos: Partial<ConfiguracionPresentismo> = {}): ConfiguracionPresentismo => ({
  categoriaId: 3, forma: "FIJO", base: "SALARIO_BASICO",
  tasa: null, montoCentavos: 100_000, vigenteDesde: "2099-01-01",
  // Las configuraciones existentes conservan el criterio anterior (TK-67).
  efecto: "PERDIDA_TOTAL", prorrateoPor: "DIAS", criterio: "ANTERIOR",
  ...datos,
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

  it("TK-67: una configuración sin efecto ni criterio conserva el criterio anterior", () => {
    const sinCriterio = {
      categoriaId: 3, forma: "FIJO", base: "SALARIO_BASICO",
      tasa: null, montoCentavos: 100_000, vigenteDesde: "2099-01-01",
    } as ConfiguracionPresentismo;
    expect(validarConfiguracionPresentismo(sinCriterio)).toMatchObject({
      efecto: "PERDIDA_TOTAL", prorrateoPor: "DIAS", criterio: "ANTERIOR",
    });
  });

  it("TK-67: rechaza un efecto, un prorrateo o un criterio desconocidos", () => {
    expect(() => validarConfiguracionPresentismo(config({
      criterio: "CONFIRMADO", efecto: "REDUCCION" as ConfiguracionPresentismo["efecto"],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionPresentismo(config({
      criterio: "CONFIRMADO", efecto: "PRORRATEO", prorrateoPor: "SEMANAS" as ConfiguracionPresentismo["prorrateoPor"],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
    expect(() => validarConfiguracionPresentismo(config({
      criterio: "OTRO" as ConfiguracionPresentismo["criterio"],
    }))).toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
  });
});

/**
 * RN-LIQ-40 (criterio anterior, TK-27): la injustificada elimina todo; la
 * justificada o pendiente prorratea por días. Se conserva para las
 * configuraciones ya guardadas (TK-67: hasta un cambio explícito).
 */
describe("importe con el criterio anterior (UC-46 · RN-LIQ-40 legado)", () => {
  const datos = {
    configuracion: config(),
    faltas: { injustificadas: 0, justificadas: 0, pendientes: 0 },
    diasProgramados: 30,
    minutosProgramados: 18_000, minutosInjustificados: 0, incidenciasMinutos: 0,
    salarioBasicoCentavos: 1_000_000,
    brutoSinFaltasCentavos: 1_000_000,
  };

  it("monto fijo completo sin faltas", () => {
    expect(calcularPresentismo(datos)).toMatchObject({
      importeCentavos: 100_000, importeLlenoCentavos: 100_000, diasTrabajados: 30,
    });
  });

  it("una falta injustificada elimina todo el presentismo", () => {
    expect(calcularPresentismo({ ...datos, faltas: { injustificadas: 1, justificadas: 0, pendientes: 0 } }).importeCentavos).toBe(0);
  });

  it("falta justificada o pendiente prorratea por trabajados sobre programados", () => {
    const propuesta = calcularPresentismo({
      ...datos, faltas: { injustificadas: 0, justificadas: 2, pendientes: 1 },
    });
    // 100.000 × 27/30 = 90.000 (half-up).
    expect(propuesta.importeCentavos).toBe(90_000);
    expect(propuesta.diasTrabajados).toBe(27);
    expect(propuesta.faltasJustificadas).toBe(2);
    expect(propuesta.faltasPendientes).toBe(1);
  });

  it("porcentaje sobre el bruto sin faltas con prorrateo", () => {
    const propuesta = calcularPresentismo({
      ...datos,
      configuracion: config({ forma: "PORCENTAJE", base: "BRUTO_SIN_FALTAS", tasa: 5000, montoCentavos: null }),
      brutoSinFaltasCentavos: 1_100_000,
      faltas: { injustificadas: 0, justificadas: 5, pendientes: 0 },
    });
    // 5 % de 1.100.000 = 55.000; × 25/30 = 45.833,33 → 45.833 (half-up).
    expect(propuesta.importeCentavos).toBe(45_833);
    expect(propuesta.importeLlenoCentavos).toBe(55_000);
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
      ...datos, faltas: { injustificadas: 0, justificadas: 31, pendientes: 0 },
    })).toThrow(expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
  });
});

/**
 * TK-67 · reglas confirmadas: la injustificada computa según el efecto
 * elegido (pérdida total o prorrateo por días/horas); la justificada no
 * reduce; la pendiente no resta sola y genera revisión manual; las
 * tardanzas y salidas anticipadas confirmadas solo cuentan en el prorrateo
 * por horas.
 */
describe("importe con el criterio confirmado (UC-45/46 · TK-67)", () => {
  const confirmado = (datos: Partial<ConfiguracionPresentismo> = {}) => config({ criterio: "CONFIRMADO", ...datos });
  const datos = {
    configuracion: confirmado({ efecto: "PRORRATEO", prorrateoPor: "DIAS" }),
    faltas: { injustificadas: 0, justificadas: 0, pendientes: 0 },
    diasProgramados: 20,
    minutosProgramados: 12_000, minutosInjustificados: 0, incidenciasMinutos: 0,
    salarioBasicoCentavos: 1_000_000,
    brutoSinFaltasCentavos: 1_000_000,
  };

  it("ejemplo del ticket: 1 falta computable en 20 días prorratea a $95.000 de $100.000", () => {
    const propuesta = calcularPresentismo({
      ...datos, faltas: { injustificadas: 1, justificadas: 0, pendientes: 0 },
    });
    expect(propuesta.importeCentavos).toBe(95_000);
    expect(propuesta.importeLlenoCentavos).toBe(100_000);
    expect(propuesta.diasTrabajados).toBe(19);
  });

  it("pérdida total: una injustificada deja el sugerido en cero y el lleno intacto", () => {
    const propuesta = calcularPresentismo({
      ...datos,
      configuracion: confirmado({ efecto: "PERDIDA_TOTAL" }),
      faltas: { injustificadas: 1, justificadas: 0, pendientes: 0 },
    });
    expect(propuesta.importeCentavos).toBe(0);
    expect(propuesta.importeLlenoCentavos).toBe(100_000);
  });

  it("la justificada no reduce en ninguno de los dos efectos", () => {
    for (const efecto of ["PERDIDA_TOTAL", "PRORRATEO"] as const) {
      const propuesta = calcularPresentismo({
        ...datos,
        configuracion: confirmado({ efecto }),
        faltas: { injustificadas: 0, justificadas: 3, pendientes: 0 },
      });
      expect(propuesta.importeCentavos).toBe(100_000);
      expect(propuesta.diasTrabajados).toBe(20);
    }
  });

  it("la pendiente genera revisión manual: no resta sola y queda registrada", () => {
    const propuesta = calcularPresentismo({
      ...datos, faltas: { injustificadas: 0, justificadas: 0, pendientes: 2 },
    });
    expect(propuesta.importeCentavos).toBe(100_000);
    expect(propuesta.faltasPendientes).toBe(2);
    expect(requiereRevisionPresentismo({ ...propuesta, estado: "PENDIENTE" })).toBe(true);
  });

  it("prorrateo por horas: restan los minutos de días injustificados y las incidencias confirmadas", () => {
    const propuesta = calcularPresentismo({
      ...datos,
      configuracion: confirmado({ efecto: "PRORRATEO", prorrateoPor: "HORAS" }),
      minutosProgramados: 12_000, minutosInjustificados: 600, incidenciasMinutos: 60,
      faltas: { injustificadas: 1, justificadas: 1, pendientes: 0 },
    });
    // (12.000 − 600 − 60) / 12.000 × 100.000 = 94.500.
    expect(propuesta.minutosTrabajados).toBe(11_340);
    expect(propuesta.importeCentavos).toBe(94_500);
  });

  it("las incidencias confirmadas no cuentan en prorrateo por días ni en pérdida total", () => {
    const porDias = calcularPresentismo({ ...datos, incidenciasMinutos: 600 });
    expect(porDias.importeCentavos).toBe(100_000);
    const perdidaTotal = calcularPresentismo({
      ...datos,
      configuracion: confirmado({ efecto: "PERDIDA_TOTAL", prorrateoPor: "HORAS" }),
      incidenciasMinutos: 600,
    });
    expect(perdidaTotal.importeCentavos).toBe(100_000);
  });

  it("prorrateo por horas sin jornada: no inventa prorrateo por días ni descuento; exige revisión", () => {
    const propuesta = calcularPresentismo({
      ...datos,
      configuracion: confirmado({ efecto: "PRORRATEO", prorrateoPor: "HORAS" }),
      minutosProgramados: 0, minutosInjustificados: 0, incidenciasMinutos: 60,
      faltas: { injustificadas: 1, justificadas: 0, pendientes: 0 },
    });
    // Sin minutos programados no se conoce la jornada: nada de caer al
    // prorrateo por días (95.000 inventado). El sugerido queda en el
    // premio completo y la revisión es obligatoria por falta de datos.
    expect(propuesta.datosInsuficientes).toBe(true);
    expect(propuesta.importeCentavos).toBe(100_000);
    expect(propuesta.importeLlenoCentavos).toBe(100_000);
    expect(propuesta.minutosTrabajados).toBe(0);
    expect(requiereRevisionPresentismo({ ...propuesta, estado: "PENDIENTE" })).toBe(true);
  });

  it("doble conteo: si injustificados más incidencias superan lo programado, no hay descuento inventado", () => {
    const propuesta = calcularPresentismo({
      ...datos,
      configuracion: confirmado({ efecto: "PRORRATEO", prorrateoPor: "HORAS" }),
      minutosProgramados: 12_000, minutosInjustificados: 11_400, incidenciasMinutos: 1_200,
      faltas: { injustificadas: 1, justificadas: 0, pendientes: 0 },
    });
    // 11.400 + 1.200 > 12.000: los datos se contradicen (posible doble
    // conteo). No se sugiere cero ni un prorrateo: revisión obligatoria.
    expect(propuesta.datosInsuficientes).toBe(true);
    expect(propuesta.importeCentavos).toBe(100_000);
    expect(requiereRevisionPresentismo({ ...propuesta, estado: "PENDIENTE" })).toBe(true);
  });

  it("límite exacto del prorrateo por horas: todo lo programado computado deja el sugerido en cero sin revisión extra", () => {
    const propuesta = calcularPresentismo({
      ...datos,
      configuracion: confirmado({ efecto: "PRORRATEO", prorrateoPor: "HORAS" }),
      minutosProgramados: 12_000, minutosInjustificados: 11_400, incidenciasMinutos: 600,
      faltas: { injustificadas: 1, justificadas: 0, pendientes: 0 },
    });
    expect(propuesta.datosInsuficientes).toBe(false);
    expect(propuesta.minutosTrabajados).toBe(0);
    expect(propuesta.importeCentavos).toBe(0);
  });

  it("con datos suficientes la propuesta no queda marcada como insuficiente", () => {
    const propuesta = calcularPresentismo({
      ...datos,
      configuracion: confirmado({ efecto: "PRORRATEO", prorrateoPor: "HORAS" }),
      minutosProgramados: 12_000, minutosInjustificados: 600, incidenciasMinutos: 60,
      faltas: { injustificadas: 1, justificadas: 0, pendientes: 0 },
    });
    expect(propuesta.datosInsuficientes).toBe(false);
  });

  it("valida los minutos de incidencias de entrada", () => {
    expect(() => calcularPresentismo({ ...datos, incidenciasMinutos: -1 })).toThrow(
      expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
    expect(() => calcularPresentismo({ ...datos, minutosInjustificados: 99_999 })).toThrow(
      expect.objectContaining({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" }));
  });
});

/** RN-LIQ-41: conserva la decisión salvo que cambien datos relevantes. */
describe("conservación de la decisión al recalcular (RN-LIQ-41 · TK-67)", () => {
  const propuesta = (datos: Partial<PropuestaPresentismo> = {}): PropuestaPresentismo => ({
    forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: 100_000,
    vigenciaUsada: "2099-01-01", faltasInjustificadas: 1, faltasJustificadas: 0, faltasPendientes: 0,
    diasProgramados: 20, diasTrabajados: 19,
    minutosProgramados: 12_000, minutosTrabajados: 11_400, incidenciasMinutos: 0,
    efecto: "PRORRATEO", prorrateoPor: "DIAS", criterio: "CONFIRMADO", datosInsuficientes: false,
    importeLlenoCentavos: 100_000, importeCentavos: 95_000, ...datos,
  });
  const previa = (estado: string, datos: Partial<PropuestaPresentismo> & {
    importeAplicadoCentavos?: number | null;
  } = {}) => ({
    estado, importeCentavos: 95_000, vigenciaUsada: "2099-01-01",
    forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: 100_000,
    efecto: "PRORRATEO", prorrateoPor: "DIAS", criterio: "CONFIRMADO", datosInsuficientes: false,
    importeLlenoCentavos: 100_000, faltasPendientes: 0, importeAplicadoCentavos: null, ...datos,
  });

  it("conserva Aplicado y Descartado si la propuesta no cambia", () => {
    expect(decisionConservada(previa("APLICADO"), propuesta()))
      .toEqual({ estado: "APLICADO", avisado: false, importeAplicadoCentavos: 95_000 });
    expect(decisionConservada(previa("DESCARTADO"), propuesta()))
      .toEqual({ estado: "DESCARTADO", avisado: false, importeAplicadoCentavos: null });
  });

  it("conserva el pago íntegro si el premio completo no cambió", () => {
    expect(decisionConservada(previa("APLICADO", { importeAplicadoCentavos: 100_000 }), propuesta()))
      .toEqual({ estado: "APLICADO", avisado: false, importeAplicadoCentavos: 100_000 });
  });

  it("vuelve a pendiente con aviso si cambia el importe sugerido o el completo", () => {
    expect(decisionConservada(previa("APLICADO"), propuesta({ importeCentavos: 90_000 })))
      .toEqual({ estado: "PENDIENTE", avisado: true, importeAplicadoCentavos: null });
    expect(decisionConservada(
      previa("APLICADO", { importeAplicadoCentavos: 100_000 }),
      propuesta({ importeLlenoCentavos: 110_000, importeCentavos: 104_500 }),
    )).toEqual({ estado: "PENDIENTE", avisado: true, importeAplicadoCentavos: null });
  });

  it("vuelve a pendiente con aviso si los datos dejan de alcanzar para prorratear", () => {
    expect(decisionConservada(
      previa("APLICADO", { datosInsuficientes: false }),
      propuesta({ datosInsuficientes: true, importeCentavos: 100_000 }),
    )).toEqual({ estado: "PENDIENTE", avisado: true, importeAplicadoCentavos: null });
  });

  it("vuelve a pendiente con aviso si aparece una falta pendiente de revisión", () => {
    expect(decisionConservada(previa("APLICADO"), propuesta({ faltasPendientes: 1 })))
      .toEqual({ estado: "PENDIENTE", avisado: true, importeAplicadoCentavos: null });
  });

  it("vuelve a pendiente con aviso si cambia la regla vigente", () => {
    expect(decisionConservada(previa("APLICADO"), propuesta({ vigenciaUsada: "2099-02-01" })))
      .toEqual({ estado: "PENDIENTE", avisado: true, importeAplicadoCentavos: null });
  });

  it("una propuesta ya pendiente sigue pendiente sin aviso", () => {
    expect(decisionConservada(previa("PENDIENTE"), propuesta({ importeCentavos: 90_000 })))
      .toEqual({ estado: "PENDIENTE", avisado: false, importeAplicadoCentavos: null });
  });

  it("la revisión es obligatoria con reducción sugerida, con pendientes o tras un cambio avisado", () => {
    expect(requiereRevisionPresentismo({ ...propuesta(), estado: "PENDIENTE" })).toBe(true);
    expect(requiereRevisionPresentismo({
      ...propuesta({ faltasInjustificadas: 0, importeCentavos: 100_000 }), estado: "PENDIENTE",
    })).toBe(false);
    expect(requiereRevisionPresentismo({
      ...propuesta({ faltasInjustificadas: 0, importeCentavos: 100_000 }), estado: "APLICADO",
    })).toBe(false);
  });
});
