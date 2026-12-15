import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearConsultarDetalleHoras, crearConsultarResumenHoras, crearGuardarHoras } from "./HorasTrabajadas";

const rrhh = unUsuario({ perfil: "RRHH" });

const horarioLv = {
  vigenteDesde: "2026-12-01",
  vigenteHasta: null,
  semanasCiclo: 1,
  reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
    diaSemana, semanaCiclo: 1,
    tramos: [{ desde: 540, hasta: 720 }, { desde: 780, hasta: 1020 }],
  })),
  reglasMensuales: [],
  excepciones: [],
};

const fila = {
  empleadoId: 7,
  legajo: "00007",
  nombreCompleto: "Ana Paz",
  categoria: "Administrativo",
  modalidad: "HORARIA",
  precioHoraCentavos: 500000,
  fechaIngreso: "2020-01-01",
  fechaEgreso: null,
  faltas: [],
  adicionales: [],
  vacaciones: [],
  carga: null,
  pagada: false,
  empresaId: 1,
};

const recargosVigentes = [
  { tipo: "HABIL", milesimas: 50000, vigenteDesde: "2026-12-01" },
];

const lector = (filaActual: Record<string, unknown>) => ({
  datosPeriodo: vi.fn().mockResolvedValue([filaActual]),
  horariosDeEmpleado: vi.fn().mockResolvedValue([horarioLv]),
  recargosVigentes: vi.fn().mockResolvedValue(recargosVigentes),
  franjasNocturnasVigentes: vi.fn().mockResolvedValue([]),
  calendarioEmpresa: vi.fn().mockResolvedValue([]),
  confirmacionFeriado: vi.fn().mockResolvedValue(null),
});

/** TK-68: horario L–V nocturno 22:00–04:00 (360 min íntegros por jornada). */
const horarioNoche = {
  vigenteDesde: "2026-12-01",
  vigenteHasta: null,
  semanasCiclo: 1,
  reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
    diaSemana, semanaCiclo: 1,
    tramos: [{ desde: 1320, hasta: 240 }],
  })),
  reglasMensuales: [],
  excepciones: [],
};

const horarioConTramo = (desde: number, hasta: number) => ({
  vigenteDesde: "2026-12-01",
  vigenteHasta: null,
  semanasCiclo: 1,
  reglasSemanales: [1, 2, 3, 4, 5].map((diaSemana) => ({
    diaSemana, semanaCiclo: 1,
    tramos: [{ desde, hasta }],
  })),
  reglasMensuales: [],
  excepciones: [],
});

describe("consultar resumen de horas trabajadas (UC-29 v2)", () => {
  it("calcula la propuesta del período desde el horario y la marca como estimación", async () => {
    const caso = crearConsultarResumenHoras(lector(fila));
    const resumen = await caso(rrhh, 2026, 12);
    const empleado = resumen[0]!;
    expect(empleado.propuesta).not.toBeNull();
    // Diciembre 2026 tiene 23 días hábiles × 420 min = 9660 min = 161 h.
    expect(empleado.propuesta?.horasPagables).toBe(161);
    expect(empleado.estado).toBe("PENDIENTE");
    expect(empleado.propuesta?.esEstimacion).toBe(true);
  });

  it("empleado sin horario: propuesta nula, estado manual y origen marcado", async () => {
    const sinHorario = { ...fila, horarios: [], carga: { horas: 160, origen: "MANUAL", motivo: null, corregidoPor: null, corregidoEn: null } };
    const lectorSin = lector(sinHorario);
    lectorSin.horariosDeEmpleado = vi.fn().mockResolvedValue([]);
    const caso = crearConsultarResumenHoras(lectorSin);
    const resumen = await caso(rrhh, 2026, 12);
    expect(resumen[0]!.propuesta).toBeNull();
    expect(resumen[0]!.estado).toBe("SIN_HORARIO_MANUAL");
    expect(resumen[0]!.guardado?.origen).toBe("MANUAL");
  });

  it("carga confirmada: estado CONFIRMADA y desfasado cuando la propuesta cambió", async () => {
    const conCarga = { ...fila, carga: { horas: 155, origen: "HORARIO", motivo: null, corregidoPor: null, corregidoEn: null } };
    const caso = crearConsultarResumenHoras(lector(conCarga));
    const resumen = await caso(rrhh, 2026, 12);
    expect(resumen[0]!.estado).toBe("CONFIRMADA");
    expect(resumen[0]!.desfasado).toBe(true); // propuesta 161 ≠ confirmadas 155
    expect(resumen[0]!.guardado?.horas).toBe(155);
  });

  it("importe propuesto de adicionales en modalidad horaria, a centavos", async () => {
    const conAdicional = { ...fila, adicionales: [{ fecha: "2026-12-07", minutos: 120, tramo: null }] };
    const caso = crearConsultarResumenHoras(lector(conAdicional));
    const resumen = await caso(rrhh, 2026, 12);
    // 2 h hábiles al 50 % sobre $ 5.000/h = $ 5.000 → 500000 centavos.
    expect(resumen[0]!.importeAdicionalesCentavos).toBe(500000);
    expect(resumen[0]!.propuesta?.recargoHoras).toEqual([
      { tipo: "HABIL", horas: 2, milesimas: 50000, importeCentavos: 500000 },
    ]);
  });

  it("modalidad mensual: adicionales sin importe (fórmula pendiente de M4)", async () => {
    const mensual = { ...fila, modalidad: "MENSUAL", precioHoraCentavos: null,
      adicionales: [{ fecha: "2026-12-07", minutos: 120, tramo: null }] };
    const caso = crearConsultarResumenHoras(lector(mensual));
    const resumen = await caso(rrhh, 2026, 12);
    expect(resumen[0]!.importeAdicionalesCentavos).toBeNull();
  });

  it("TK-67: mensual expone el desglose de horas extra con básico/divisor y el importe al bruto", async () => {
    const mensual = {
      ...fila, modalidad: "MENSUAL", precioHoraCentavos: null, precioMensualCentavos: 96000000,
      horasExtraConfiguracion: { alcance: "DIARIO", umbralMinutos: 480, divisorHoras: 200, vigenteDesde: "2026-12-01" },
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1020, hasta: 1140 } }],
    };
    const resumen = await crearConsultarResumenHoras(lector(mensual))(rrhh, 2026, 12);
    // El lunes 07/12 suma 420 de jornada + 120 adicionales = 540 min: 60 extra.
    // Valor hora: 96000000 ÷ 200 = 480000; 1 h × 1,50 = 720000.
    expect(resumen[0]!.horasExtra).toMatchObject({
      estado: "OK", criterio: "DIARIO", umbralMinutos: 480,
      minutosExtra: 60, horasExtra: 1, valorHoraBaseCentavos: 480000,
      importeExtraCentavos: 720000, importeBrutoCentavos: 720000,
      detallePorRecargo: [{ tipo: "HABIL", minutosExtra: 60, horasExtra: 1, milesimas: 50000, importeCentavos: 720000 }],
    });
  });

  it("TK-67: horaria expone el recargo a pagar sin duplicar la base ya incluida en la carga", async () => {
    const horaria = {
      ...fila,
      horasExtraConfiguracion: { alcance: "DIARIO", umbralMinutos: 480, divisorHoras: null, vigenteDesde: "2026-12-01" },
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1020, hasta: 1140 } }],
    };
    const resumen = await crearConsultarResumenHoras(lector(horaria))(rrhh, 2026, 12);
    // Valor hora $5.000: extra completo 750000; al bruto solo el 50 % (250000),
    // porque la carga confirmada ya incluye esa hora al precio por hora.
    expect(resumen[0]!.horasExtra).toMatchObject({
      estado: "OK", valorHoraBaseCentavos: 500000,
      importeExtraCentavos: 750000, importeBrutoCentavos: 250000,
      detallePorRecargo: [{ tipo: "HABIL", minutosExtra: 60, importeCentavos: 750000, importeBrutoCentavos: 250000 }],
    });
  });

  it("TK-67: una carga corregida por debajo del trabajo efectivo no convalida el recargo", async () => {
    const corregidaAbajo = {
      ...fila,
      horasExtraConfiguracion: { alcance: "DIARIO", umbralMinutos: 480, divisorHoras: null, vigenteDesde: "2026-12-01" },
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1020, hasta: 1140 } }],
      // El detalle suma 9.780 min efectivos (163 h); la corrección dice 100 h.
      carga: { horas: 100, origen: "HORARIO", motivo: "Corrección a la baja", corregidoPor: null, corregidoEn: null },
    };
    const resumen = await crearConsultarResumenHoras(lector(corregidaAbajo))(rrhh, 2026, 12);
    expect(resumen[0]!.estado).toBe("CORREGIDA");
    expect(resumen[0]!.horasExtra).toMatchObject({ estado: "SIN_DETALLE", motivo: "CARGA_INSUFICIENTE" });
  });

  it("TK-67: la carga consistente con el detalle sí expone el recargo a liquidar", async () => {
    const consistente = {
      ...fila,
      horasExtraConfiguracion: { alcance: "DIARIO", umbralMinutos: 480, divisorHoras: null, vigenteDesde: "2026-12-01" },
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1020, hasta: 1140 } }],
      carga: { horas: 163, origen: "HORARIO", motivo: null, corregidoPor: null, corregidoEn: null },
    };
    const resumen = await crearConsultarResumenHoras(lector(consistente))(rrhh, 2026, 12);
    expect(resumen[0]!.horasExtra).toMatchObject({ estado: "OK", importeBrutoCentavos: 250000 });
  });

  it("TK-67: sin configuración de categoría no hay desglose ni pedido de detalle", async () => {
    const resumen = await crearConsultarResumenHoras(lector(fila))(rrhh, 2026, 12);
    expect(resumen[0]!.horasExtra).toMatchObject({
      estado: "SIN_CONFIGURACION", minutosExtra: 0, importeBrutoCentavos: 0,
    });
  });

  it("TK-67: con configuración pero sin horario pide el detalle para clasificar", async () => {
    const sinHorario = {
      ...fila, modalidad: "MENSUAL", precioHoraCentavos: null, precioMensualCentavos: 96000000,
      horasExtraConfiguracion: { alcance: "DIARIO", umbralMinutos: 480, divisorHoras: 200, vigenteDesde: "2026-12-01" },
      carga: { horas: 160, origen: "MANUAL", motivo: null, corregidoPor: null, corregidoEn: null },
    };
    const lectorSin = lector(sinHorario);
    lectorSin.horariosDeEmpleado = vi.fn().mockResolvedValue([]);
    const resumen = await crearConsultarResumenHoras(lectorSin)(rrhh, 2026, 12);
    expect(resumen[0]!.propuesta).toBeNull();
    expect(resumen[0]!.horasExtra).toMatchObject({ estado: "SIN_DETALLE", motivo: "SIN_HORARIO" });
  });

  it("período con planilla pagada: queda marcado y congelado", async () => {
    const pagada = { ...fila, carga: { horas: 161, origen: "HORARIO", motivo: null, corregidoPor: null, corregidoEn: null }, pagada: true };
    const caso = crearConsultarResumenHoras(lector(pagada));
    const resumen = await caso(rrhh, 2026, 12);
    expect(resumen[0]!.pagadaCongelada).toBe(true);
  });

  it("RN-AUT-03: sin horas:cargar no consulta el resumen", async () => {
    const datosPeriodo = vi.fn();
    const caso = crearConsultarResumenHoras({ datosPeriodo, horariosDeEmpleado: vi.fn(), recargosVigentes: vi.fn() });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), 2026, 12))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(datosPeriodo).not.toHaveBeenCalled();
  });
});

describe("consultar detalle diario (UC-29 v2)", () => {
  it("devuelve el detalle por fecha con pagables y motivo de las no pagables", async () => {
    const conFalta = { ...fila, faltas: [{ fechaDesde: "2026-12-10", fechaHasta: "2026-12-10", descuentaSueldo: true, estadoJustificacion: "SIN_JUSTIFICAR" }] };
    const caso = crearConsultarDetalleHoras(lector(conFalta));
    const detalle = await caso(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle).not.toBeNull();
    const jueves = detalle!.fechas.find((f) => f.fecha === "2026-12-10")!;
    expect(jueves.pagables).toBe(0);
    expect(jueves.motivoNoPagable).toContain("FALTA");
    expect(detalle!.propuesta?.horasPropuestas).toBe(154); // 161 − 7
  });

  it("TK-67: el detalle diario marca los minutos extra de cada fecha", async () => {
    const conExtra = {
      ...fila, modalidad: "MENSUAL", precioHoraCentavos: null, precioMensualCentavos: 96000000,
      horasExtraConfiguracion: { alcance: "DIARIO", umbralMinutos: 480, divisorHoras: 200, vigenteDesde: "2026-12-01" },
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1020, hasta: 1140 } }],
    };
    const detalle = await crearConsultarDetalleHoras(lector(conExtra))(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-07")).toMatchObject({ minutosExtra: 60 });
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-08")).toMatchObject({ minutosExtra: 0 });
  });

  it("RN-AUT-03: sin horas:cargar no consulta el detalle", async () => {
    const datosPeriodo = vi.fn();
    const caso = crearConsultarDetalleHoras({ datosPeriodo, horariosDeEmpleado: vi.fn(), recargosVigentes: vi.fn() });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), idDe<"Empleado">(7), 2026, 12))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  });
});

describe("jornada nocturna en el detalle (TK-68 · RN-LIQ-49 y RN-LIQ-50)", () => {
  it("TK-68 · RN-LIQ-50: la estimación programada cuenta el horario completo y la efectiva excluye falta y vacaciones", async () => {
    const filaNoche = {
      ...fila, categoriaId: 42,
      faltas: [{ fechaDesde: "2026-12-10", fechaHasta: "2026-12-10", descuentaSueldo: true, estadoJustificacion: "SIN_JUSTIFICAR" }],
      vacaciones: [{ fechaDesde: "2026-12-14", fechaHasta: "2026-12-15" }],
    };
    const lectorNoche = lector(filaNoche);
    lectorNoche.horariosDeEmpleado = vi.fn().mockResolvedValue([horarioNoche]);
    const detalle = await crearConsultarDetalleHoras(lectorNoche)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle).not.toBeNull();
    const nocturna = detalle!.jornadaNocturna;
    // Sin fichadas todo es estimación desde el horario y los datos registrados.
    expect(nocturna.estado).toBe("OK");
    expect(nocturna.esEstimacion).toBe(true);
    // Diciembre 2026: 23 jornadas L–V de 360 min íntegramente nocturnos.
    expect(nocturna.programada).toMatchObject({
      cantidadJornadas: 23, cantidadIntegramenteNocturnas: 23, minutosNocturnos: 8280,
    });
    // La efectiva excluye la fecha de falta y las dos de vacaciones: 20 jornadas.
    expect(nocturna.efectiva).toMatchObject({
      cantidadJornadas: 20, cantidadIntegramenteNocturnas: 20, minutosNocturnos: 7200,
    });
    // Por fecha calendario: el 07/12 aporta 120 min (22:00–24:00) y el 08/12 suma el
    // cruce del día anterior (00:00–04:00 = 240) más su propio tramo vespertino (120).
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-07")).toMatchObject({
      tipoJornadaNocturnaEfectiva: "INTEGRAMENTE_NOCTURNA", minutosNocturnosEfectivos: 120,
    });
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-08")).toMatchObject({
      minutosNocturnosEfectivos: 360,
    });
    // La fecha de falta no inicia jornada efectiva, aunque sí programada; los
    // 240 min que le atribuye el calendario son el cruce 00:00–04:00 de la
    // jornada trabajada del 09/12.
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-10")).toMatchObject({
      tipoJornadaNocturnaEfectiva: null, minutosNocturnosEfectivos: 240,
    });
  });

  it("TK-68 · RN-LIQ-49: la franja vigente se resuelve por fecha; antes rige la legal y después la ampliada de la categoría", async () => {
    const filaVigencia = { ...fila, categoriaId: 42 };
    const lectorVigencia = lector(filaVigencia);
    lectorVigencia.horariosDeEmpleado = vi.fn().mockResolvedValue([horarioConTramo(1140, 1320)]); // 19:00–22:00
    lectorVigencia.franjasNocturnasVigentes = vi.fn().mockImplementation(
      async (_actor: unknown, _categoriaId: number, fechas: readonly string[]) =>
        fechas.filter((fecha) => fecha >= "2026-12-15")
          .map((fecha) => ({ fecha, desdeMinutos: 1200, hastaMinutos: 360 })),
    );
    const detalle = await crearConsultarDetalleHoras(lectorVigencia)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    // Lunes 14/12 con la legal 21:00–06:00: 60 min nocturnos (21:00–22:00), mixta.
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-14")).toMatchObject({
      tipo: "MIXTA", minutosNocturnos: 60, minutosMixtaEquivalentes: 8,
    });
    // Martes 15/12 con la franja de la categoría 20:00–06:00: 120 min nocturnos.
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-15")).toMatchObject({
      tipo: "MIXTA", minutosNocturnos: 120, minutosMixtaEquivalentes: 16,
    });
    expect(nocturna.franjasAplicadas).toEqual(expect.arrayContaining([
      expect.objectContaining({ desdeMinutos: 1260, hastaMinutos: 360, origen: "LEGAL" }),
      expect.objectContaining({ desdeMinutos: 1200, hastaMinutos: 360, origen: "CATEGORIA" }),
    ]));
    const llamada = lectorVigencia.franjasNocturnasVigentes.mock.calls[0]!;
    expect(llamada[1]).toBe(42);
    expect(llamada[2]).toEqual(expect.arrayContaining(["2026-12-14", "2026-12-15"]));
  });

  it("TK-68 · RN-LIQ-50: el adicional con tramo cuenta en la efectiva y no en la programada; el de minutos sin tramo queda sin clasificar", async () => {
    const conAdicionales = {
      ...fila, categoriaId: 42,
      adicionales: [
        { fecha: "2026-12-07", minutos: null, tramo: { desde: 1260, hasta: 1380 } }, // 21:00–23:00
        { fecha: "2026-12-08", minutos: 120, tramo: null },
      ],
    };
    const detalle = await crearConsultarDetalleHoras(lector(conAdicionales))(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    expect(nocturna.programada?.jornadas.find((j) => j.fecha === "2026-12-07")).toMatchObject({
      tipo: "DIURNA", minutosNocturnos: 0,
    });
    // La jornada diurna (420) más el tramo adicional nocturno (120) forman una mixta.
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-07")).toMatchObject({
      tipo: "MIXTA", minutosTotales: 540, minutosNocturnos: 120, minutosMixtaEquivalentes: 16,
    });
    expect(nocturna.efectiva?.minutosAdicionalesSinTramo).toBe(120);
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-07")).toMatchObject({
      tipoJornadaNocturnaEfectiva: "MIXTA", minutosNocturnosEfectivos: 120,
    });
  });

  it("TK-68 · RN-LIQ-50: sin horario ni adicionales con tramo no hay clasificación; con solo el adicional, la efectiva sale de ese tramo", async () => {
    const sinHorario = lector({ ...fila, categoriaId: 42 });
    sinHorario.horariosDeEmpleado = vi.fn().mockResolvedValue([]);
    const sinDetalle = await crearConsultarDetalleHoras(sinHorario)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(sinDetalle!.jornadaNocturna).toMatchObject({
      estado: "SIN_HORARIO", programada: null, efectiva: null,
    });

    const soloAdicional = lector({
      ...fila, categoriaId: 42,
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 1320, hasta: 240 } }],
    });
    soloAdicional.horariosDeEmpleado = vi.fn().mockResolvedValue([]);
    const detalle = await crearConsultarDetalleHoras(soloAdicional)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle!.jornadaNocturna).toMatchObject({ estado: "OK", programada: null });
    expect(detalle!.jornadaNocturna.efectiva).toMatchObject({
      cantidadJornadas: 1, cantidadIntegramenteNocturnas: 1, minutosNocturnos: 360,
    });
    expect(detalle!.jornadaNocturna.esEstimacion).toBe(true);
  });

  it("TK-68 · RN-LIQ-50: un adicional solapado con la jornada invalida la efectiva sin inventar otra clasificación", async () => {
    const solapado = {
      ...fila, categoriaId: 42,
      adicionales: [{ fecha: "2026-12-07", minutos: null, tramo: { desde: 600, hasta: 660 } }],
    };
    const detalle = await crearConsultarDetalleHoras(lector(solapado))(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle!.jornadaNocturna.estado).toBe("SIN_DETALLE");
    expect(detalle!.jornadaNocturna.efectiva).toBeNull();
    expect(detalle!.jornadaNocturna.programada?.cantidadDiurnas).toBe(23);
  });

  it("TK-68 · RN-LIQ-49: sin categoría se aplica la franja legal sin leer configuraciones", async () => {
    const sinCategoria = lector(fila);
    sinCategoria.horariosDeEmpleado = vi.fn().mockResolvedValue([horarioConTramo(1200, 1320)]); // 20:00–22:00
    const detalle = await crearConsultarDetalleHoras(sinCategoria)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(sinCategoria.franjasNocturnasVigentes).not.toHaveBeenCalled();
    expect(detalle!.jornadaNocturna.franjasAplicadas).toEqual([
      expect.objectContaining({ desdeMinutos: 1260, hastaMinutos: 360, origen: "LEGAL" }),
    ]);
    // 20:00–22:00 con la legal: 60 min nocturnos (21:00–22:00), jornada mixta.
    expect(detalle!.jornadaNocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-07")).toMatchObject({
      tipo: "MIXTA", minutosNocturnos: 60,
    });
  });

  it("TK-68 · RN-LIQ-50: superar el límite general de 7 h se informa sin asumir régimen rotativo ni importe alguno", async () => {
    const lectorLimite = lector({ ...fila, categoriaId: 42 });
    lectorLimite.horariosDeEmpleado = vi.fn().mockResolvedValue([horarioConTramo(1260, 360)]); // 21:00–06:00
    const detalle = await crearConsultarDetalleHoras(lectorLimite)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const efectiva = detalle!.jornadaNocturna.efectiva!;
    expect(efectiva).toMatchObject({
      cantidadIntegramenteNocturnas: 23, cantidadQueExcedenLimiteIntegra: 23,
      limiteIntegraMinutos: 420, limiteIntegraAplica: true,
    });
    expect(efectiva.jornadas.find((j) => j.fecha === "2026-12-07")).toMatchObject({
      minutosTotales: 540, minutosSobreLimiteIntegra: 120, excedeLimiteIntegra: true,
    });
    // Ni equivalencia liquidada ni centavos: este detalle solo clasifica.
    expect(JSON.stringify(detalle!.jornadaNocturna)).not.toContain("mporte");
    expect(JSON.stringify(detalle!.jornadaNocturna)).not.toContain("entavos");
  });

  it("TK-68 · RN-AUT-03/04: sin permiso no se leen franjas y fuera de alcance el detalle es nulo sin leerlas", async () => {
    const conPermiso = lector({ ...fila, categoriaId: 42 });
    await expect(crearConsultarDetalleHoras(conPermiso)(unUsuario({ perfil: "EMPLEADO" }), idDe<"Empleado">(7), 2026, 12))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(conPermiso.datosPeriodo).not.toHaveBeenCalled();
    expect(conPermiso.franjasNocturnasVigentes).not.toHaveBeenCalled();

    const enAlcance = lector({ ...fila, categoriaId: 42 });
    const detalle = await crearConsultarDetalleHoras(enAlcance)(rrhh, idDe<"Empleado">(999), 2026, 12);
    expect(detalle).toBeNull();
    expect(enAlcance.franjasNocturnasVigentes).not.toHaveBeenCalled();
  });
});

describe("jornada nocturna con calendario y confirmaciones (TK-68 · RN-LIQ-47 y RN-LIQ-48)", () => {
  const feriadoDic08 = { id: 10, fecha: "2026-12-08", nombre: "Feriado de prueba", tipo: "FERIADO_NACIONAL" };

  const lectorNocheConCalendario = () => {
    const lectorNoche = lector({ ...fila, categoriaId: 42 });
    lectorNoche.horariosDeEmpleado = vi.fn().mockResolvedValue([horarioNoche]);
    lectorNoche.calendarioEmpresa = vi.fn().mockResolvedValue([feriadoDic08]);
    return lectorNoche;
  };

  it("TK-68 · RN-LIQ-48: feriado pendiente de confirmar no simula trabajo por horario en la efectiva (ni el cruce desde el día anterior)", async () => {
    const caso = lectorNocheConCalendario();
    caso.confirmacionFeriado = vi.fn().mockResolvedValue(null); // SIN_CONFIRMAR
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    // La programada sigue siendo el horario completo; desde TK-103 (ronda 2) la
    // propuesta ya no paga la jornada del feriado sin confirmar: 7680 min.
    expect(nocturna.programada).toMatchObject({ cantidadJornadas: 23, minutosNocturnos: 8280 });
    expect(detalle!.propuesta?.horasPropuestas).toBe(128); // 8040 − 360 del feriado sin confirmar
    // La efectiva excluye la jornada del feriado y trunca a medianoche la que cruza desde el 07/12.
    expect(nocturna.efectiva).toMatchObject({
      cantidadJornadas: 22, cantidadIntegramenteNocturnas: 22, minutosNocturnos: 7680,
    });
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-07")).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosTotales: 120,
    });
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toBeUndefined();
    // El 09/12 ya no recibe el cruce 00:00–04:00 de la jornada excluida: solo su tramo propio.
    expect(nocturna.efectiva?.detallePorFecha.find((d) => d.fecha === "2026-12-09")?.minutosNocturnos).toBe(120);
    expect(nocturna.feriadosNacionales).toEqual([
      { fecha: "2026-12-08", nombre: "Feriado de prueba", confirmacion: "SIN_CONFIRMAR" },
    ]);
    // El calendario se lee hasta el día siguiente al período (cruce del 31/12).
    expect(caso.calendarioEmpresa).toHaveBeenCalledWith(rrhh, "2026-12-01", "2027-01-01");
    expect(caso.confirmacionFeriado.mock.calls[0]![1]).toBe(7);
    expect(caso.confirmacionFeriado.mock.calls[0]![2]).toBe(10);
  });

  it("TK-68 · RN-LIQ-48: confirmado sin trabajo se distingue del pendiente aunque ambos dejen la efectiva en cero ese día", async () => {
    const caso = lectorNocheConCalendario();
    caso.confirmacionFeriado = vi.fn().mockResolvedValue([]); // CONFIRMADA_SIN_TRABAJO
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    expect(nocturna.efectiva).toMatchObject({ cantidadJornadas: 22, minutosNocturnos: 7680 });
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toBeUndefined();
    expect(nocturna.feriadosNacionales).toEqual([
      { fecha: "2026-12-08", nombre: "Feriado de prueba", confirmacion: "CONFIRMADA_SIN_TRABAJO" },
    ]);
    expect(detalle!.propuesta?.horasPropuestas).toBe(128); // confirmado sin trabajo: 0 pagables ese día (TK-103 ronda 2)
  });

  it("TK-68 · RN-LIQ-48: confirmado con trabajo reemplaza la jornada programada del feriado por los tramos confirmados", async () => {
    const caso = lectorNocheConCalendario();
    caso.confirmacionFeriado = vi.fn().mockResolvedValue([{ desde: 540, hasta: 1020 }]); // 09:00–17:00
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    expect(nocturna.programada?.jornadas.find((j) => j.fecha === "2026-12-08")).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosNocturnos: 360,
    });
    expect(nocturna.efectiva).toMatchObject({
      cantidadJornadas: 23, cantidadDiurnas: 1, cantidadIntegramenteNocturnas: 22, minutosNocturnos: 7680,
    });
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toMatchObject({
      tipo: "DIURNA", minutosTotales: 480, minutosNocturnos: 0,
    });
    expect(nocturna.feriadosNacionales[0]).toMatchObject({ confirmacion: "CONFIRMADA_CON_TRABAJO" });
  });

  it("TK-68 · RN-LIQ-48: un tramo confirmado que cruza medianoche reparte sus minutos entre el feriado y el día siguiente", async () => {
    const caso = lectorNocheConCalendario();
    caso.confirmacionFeriado = vi.fn().mockResolvedValue([{ desde: 1320, hasta: 240 }]); // 22:00–04:00
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosTotales: 360,
    });
    // 09/12: cruce confirmado del feriado (240) + tramo propio de su jornada (120).
    expect(nocturna.efectiva?.detallePorFecha.find((d) => d.fecha === "2026-12-09")?.minutosNocturnos).toBe(360);
    expect(nocturna.efectiva).toMatchObject({ cantidadJornadas: 23, minutosNocturnos: 8040 });
  });

  it("TK-68 · RN-LIQ-48 · RN-AUT-03: sin feriados:administrar no se llaman las confirmaciones y tampoco se simula el feriado", async () => {
    const caso = lectorNocheConCalendario();
    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] });
    const detalle = await crearConsultarDetalleHoras(caso)(jefe, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    expect(caso.confirmacionFeriado).not.toHaveBeenCalled();
    expect(caso.calendarioEmpresa).toHaveBeenCalled();
    expect(nocturna.efectiva).toMatchObject({ cantidadJornadas: 22, minutosNocturnos: 7680 });
    expect(nocturna.feriadosNacionales).toEqual([
      { fecha: "2026-12-08", nombre: "Feriado de prueba", confirmacion: "SIN_ACCESO" },
    ]);
    expect(detalle!.propuesta?.horasPropuestas).toBe(128); // sin acceso: 0 pagables en el feriado (TK-103 ronda 2)
  });

  it("TK-68 · RN-LIQ-47: un día no laborable no excluye la jornada en la nocturna, pero TK-103 lo saca de la propuesta", async () => {
    const caso = lectorNocheConCalendario();
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([{ ...feriadoDic08, tipo: "DIA_NO_LABORABLE" }]);
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    // La nocturna (TK-68) sigue sin pedir confirmaciones de días no laborables;
    // la propuesta (TK-103 ronda 2) sí lee la confirmación y deja la fecha en 0.
    expect(caso.confirmacionFeriado).toHaveBeenCalledTimes(1);
    expect(detalle!.propuesta?.horasPagables).toBe(128);
    expect(nocturna.efectiva).toMatchObject({ cantidadJornadas: 23, minutosNocturnos: 8280 });
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosTotales: 360,
    });
    expect(nocturna.feriadosNacionales).toEqual([]);
  });

  it("TK-68 · RN-LIQ-47: sin feriados en el calendario la efectiva conserva el comportamiento previo y el resumen lee el calendario (TK-103)", async () => {
    const caso = lectorNocheConCalendario();
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([]);
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle!.jornadaNocturna.efectiva).toMatchObject({ cantidadJornadas: 23, minutosNocturnos: 8280 });
    expect(detalle!.jornadaNocturna.feriadosNacionales).toEqual([]);
    expect(caso.confirmacionFeriado).not.toHaveBeenCalled();

    const resumenLector = lectorNocheConCalendario();
    const resumen = await crearConsultarResumenHoras(resumenLector)(rrhh, 2026, 12);
    // TK-103 (ronda 2): el resumen también lee el calendario para no pagar la
    // jornada del feriado sin confirmar (8040 − 360 = 7680 min).
    expect(resumen[0]!.propuesta?.horasPropuestas).toBe(128);
    expect(resumenLector.calendarioEmpresa).toHaveBeenCalled();
    expect(resumenLector.confirmacionFeriado).toHaveBeenCalledTimes(1);
  });

  it("TK-68 · RN-LIQ-48: el cruce desde el último día del período hacia un feriado del día siguiente se trunca a medianoche", async () => {
    const caso = lector({ ...fila, categoriaId: 42 });
    caso.horariosDeEmpleado = vi.fn().mockResolvedValue([horarioNoche]);
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([
      { id: 11, fecha: "2027-01-01", nombre: "Año nuevo", tipo: "FERIADO_NACIONAL" },
    ]);
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    expect(nocturna.programada?.jornadas.find((j) => j.fecha === "2026-12-31")).toMatchObject({
      minutosTotales: 360,
    });
    // La jornada del 31/12 queda truncada a las 24:00: no simula trabajo del feriado del 01/01.
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-31")).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosTotales: 120,
    });
    expect(nocturna.efectiva).toMatchObject({ cantidadJornadas: 23, minutosNocturnos: 8040 });
    // El feriado queda fuera del período consultado: no se lista ni se pide su confirmación.
    expect(nocturna.feriadosNacionales).toEqual([]);
    expect(caso.confirmacionFeriado).not.toHaveBeenCalled();
  });

  it("TK-68 · RN-AUT-04: fuera de alcance no se lee el calendario ni las confirmaciones", async () => {
    const caso = lectorNocheConCalendario();
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(999), 2026, 12);
    expect(detalle).toBeNull();
    expect(caso.calendarioEmpresa).not.toHaveBeenCalled();
    expect(caso.confirmacionFeriado).not.toHaveBeenCalled();
  });

  it("TK-68 · RN-LIQ-48: un adicional con tramo en fecha de feriado pendiente no acredita trabajo efectivo", async () => {
    const caso = lector({ ...fila, categoriaId: 42, adicionales: [{ fecha: "2026-12-08", minutos: null, tramo: { desde: 1260, hasta: 1380 } }] });
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([feriadoDic08]);
    caso.confirmacionFeriado = vi.fn().mockResolvedValue(null); // pendiente
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toBeUndefined();
    expect(nocturna.efectiva).toMatchObject({ cantidadJornadas: 22 });
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-08")).toMatchObject({
      tipoJornadaNocturnaEfectiva: null, minutosNocturnosEfectivos: 0,
    });
    // TK-103 (ronda 2): el adicional en una fecha del calendario tampoco acredita
    // trabajo en la propuesta; solo la confirmación lo hace.
    expect(detalle!.propuesta?.horasAdicionales).toBe(0);
  });

  it("TK-68 · RN-LIQ-48: confirmado sin trabajo tampoco admite el adicional de ese día como efectivo", async () => {
    const caso = lector({ ...fila, categoriaId: 42, adicionales: [{ fecha: "2026-12-08", minutos: null, tramo: { desde: 1260, hasta: 1380 } }] });
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([feriadoDic08]);
    caso.confirmacionFeriado = vi.fn().mockResolvedValue([]); // confirmado sin trabajo
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle!.jornadaNocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toBeUndefined();
    expect(detalle!.jornadaNocturna.feriadosNacionales[0]).toMatchObject({ confirmacion: "CONFIRMADA_SIN_TRABAJO" });
  });

  it("TK-68 · RN-LIQ-48: con confirmación con trabajo, en el feriado solo acreditan los tramos confirmados (no el adicional)", async () => {
    const caso = lector({ ...fila, categoriaId: 42, adicionales: [{ fecha: "2026-12-08", minutos: null, tramo: { desde: 1260, hasta: 1380 } }] });
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([feriadoDic08]);
    caso.confirmacionFeriado = vi.fn().mockResolvedValue([{ desde: 540, hasta: 1020 }]); // 09:00–17:00
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle!.jornadaNocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toMatchObject({
      tipo: "DIURNA", minutosTotales: 480, minutosNocturnos: 0,
    });
  });

  it("TK-68 · RN-LIQ-48: el adicional que cruza hacia el feriado conserva solo la porción previa a medianoche; el que inicia en el feriado queda fuera entero", async () => {
    const caso = lector({
      ...fila, categoriaId: 42,
      adicionales: [
        { fecha: "2026-12-07", minutos: null, tramo: { desde: 1320, hasta: 240 } }, // cruza hacia el feriado
        { fecha: "2026-12-08", minutos: null, tramo: { desde: 1320, hasta: 240 } }, // inicia en el feriado
      ],
    });
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([feriadoDic08]);
    caso.confirmacionFeriado = vi.fn().mockResolvedValue(null); // pendiente
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    // 07/12: jornada diurna del horario (420) + porción previa del adicional cruzado (22:00–24:00 = 120).
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-07")).toMatchObject({
      minutosTotales: 540, minutosNocturnos: 120,
    });
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toBeUndefined();
    expect(nocturna.efectiva?.detallePorFecha.find((d) => d.fecha === "2026-12-08")?.minutosNocturnos ?? 0).toBe(0);
    expect(nocturna.efectiva?.detallePorFecha.find((d) => d.fecha === "2026-12-09")?.minutosNocturnos ?? 0).toBe(0);
  });

  it("TK-68 · RN-LIQ-48: feriados consecutivos — el arrastre confirmado hacia el segundo se recorta y no duplica su tramo propio confirmado", async () => {
    const caso = lectorNocheConCalendario();
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([
      { id: 10, fecha: "2026-12-08", nombre: "Feriado uno", tipo: "FERIADO_NACIONAL" },
      { id: 11, fecha: "2026-12-09", nombre: "Feriado dos", tipo: "FERIADO_NACIONAL" },
    ]);
    caso.confirmacionFeriado = vi.fn().mockImplementation(async (_a: unknown, _e: unknown, calendarioId: number) =>
      calendarioId === 10
        ? [{ desde: 1320, hasta: 240 }] // 08/12: 22:00–04:00, arrastra sobre el 09/12
        : [{ desde: 0, hasta: 480 }]); // 09/12: 00:00–08:00, se solapa con el arrastre si no se recorta
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    expect(nocturna.estado).toBe("OK");
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toMatchObject({
      tipo: "INTEGRAMENTE_NOCTURNA", minutosTotales: 120,
    });
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-09")).toMatchObject({
      tipo: "MIXTA", minutosTotales: 480, minutosNocturnos: 360,
    });
    // El 09/12 cuenta solo su tramo confirmado (00:00–06:00 nocturnos), sin sumar el arrastre duplicado.
    expect(nocturna.efectiva?.detallePorFecha.find((d) => d.fecha === "2026-12-09")?.minutosNocturnos).toBe(360);
    expect(nocturna.feriadosNacionales.map((f) => f.confirmacion)).toEqual([
      "CONFIRMADA_CON_TRABAJO", "CONFIRMADA_CON_TRABAJO",
    ]);
  });

  it("TK-68 · RN-LIQ-48: feriados consecutivos con el segundo pendiente — su jornada no computa y el arrastre del primero se recorta", async () => {
    const caso = lectorNocheConCalendario();
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([
      { id: 10, fecha: "2026-12-08", nombre: "Feriado uno", tipo: "FERIADO_NACIONAL" },
      { id: 11, fecha: "2026-12-09", nombre: "Feriado dos", tipo: "FERIADO_NACIONAL" },
    ]);
    caso.confirmacionFeriado = vi.fn().mockImplementation(async (_a: unknown, _e: unknown, calendarioId: number) =>
      calendarioId === 10 ? [{ desde: 1320, hasta: 240 }] : null);
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    const nocturna = detalle!.jornadaNocturna;
    expect(nocturna.estado).toBe("OK");
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-08")).toMatchObject({
      minutosTotales: 120,
    });
    expect(nocturna.efectiva?.jornadas.find((j) => j.fecha === "2026-12-09")).toBeUndefined();
    expect(nocturna.efectiva?.detallePorFecha.find((d) => d.fecha === "2026-12-09")?.minutosNocturnos ?? 0).toBe(0);
    expect(nocturna.feriadosNacionales.map((f) => f.confirmacion)).toEqual([
      "CONFIRMADA_CON_TRABAJO", "SIN_CONFIRMAR",
    ]);
  });
});

/**
 * TK-103 (ronda 2) · UC-29 · RN-LIQ-27/53/54: la propuesta no paga por la jornada
 * normal ninguna fecha del calendario; sin eso, la horaria cobraba la base
 * programada Y el rubro de feriado no trabajado por las mismas horas.
 */
describe("TK-103 · UC-29: propuesta en fechas del calendario (sin doble pago)", () => {
  const feriadoDic08 = {
    id: 10, fecha: "2026-12-08", nombre: "Feriado de prueba",
    tipo: "FERIADO_NACIONAL" as const, pagaSiNoTrabaja: false,
  };

  const lectorConCalendario = () => {
    const caso = lector(fila);
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([feriadoDic08]);
    return caso;
  };

  it("TK-103 · RN-LIQ-53: horaria con feriado del calendario sin confirmar: propuesta sin esa fecha (154 h, no 161)", async () => {
    const caso = lectorConCalendario();
    caso.confirmacionFeriado = vi.fn().mockResolvedValue(null);
    const resumen = await crearConsultarResumenHoras(caso)(rrhh, 2026, 12);
    // 23 días hábiles × 420 min = 9660; el feriado sin confirmar sale de la base.
    expect(resumen[0]!.propuesta?.horasPagables).toBe(154);
    expect(resumen[0]!.propuesta?.horasPropuestas).toBe(154);

    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-08")).toMatchObject({
      programados: 420, pagables: 0, motivoNoPagable: "FERIADO: se paga aparte", esFeriado: true,
    });
  });

  it("TK-103 · RN-LIQ-52: feriado trabajado: la base de la propuesta son los tramos confirmados", async () => {
    const caso = lectorConCalendario();
    caso.confirmacionFeriado = vi.fn().mockResolvedValue([{ desde: 540, hasta: 720 }]);
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-08")).toMatchObject({
      pagables: 180, motivoNoPagable: "FERIADO TRABAJADO: solo cuentan los tramos confirmados",
    });
    expect(detalle!.propuesta?.horasPagables).toBe(157); // 9660 − 420 + 180
  });

  it("TK-103 · UC-29: sin feriados:administrar la confirmación no se lee y la fecha queda en 0", async () => {
    const caso = lectorConCalendario();
    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] });
    const detalle = await crearConsultarDetalleHoras(caso)(jefe, idDe<"Empleado">(7), 2026, 12);
    expect(caso.confirmacionFeriado).not.toHaveBeenCalled();
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-08")).toMatchObject({
      pagables: 0, motivoNoPagable: "Confirmación de feriado no visible",
    });
  });

  it("TK-103 · RN-LIQ-54: día no laborable sin marca ni trabajo confirmado: 0 en la propuesta", async () => {
    const caso = lector(fila);
    caso.calendarioEmpresa = vi.fn().mockResolvedValue([{ ...feriadoDic08, tipo: "DIA_NO_LABORABLE" as const }]);
    caso.confirmacionFeriado = vi.fn().mockResolvedValue(null);
    const detalle = await crearConsultarDetalleHoras(caso)(rrhh, idDe<"Empleado">(7), 2026, 12);
    expect(detalle!.fechas.find((f) => f.fecha === "2026-12-08")).toMatchObject({
      pagables: 0, motivoNoPagable: "DÍA NO LABORABLE sin trabajo confirmado",
    });
    expect(detalle!.propuesta?.horasPagables).toBe(154);
  });
});

describe("guardar horas (confirmar o corregir, UC-29 v2)", () => {
  it("guarda las horas con motivo y auditoría", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarHoras({ guardar });
    await expect(caso(rrhh, idDe<"Empleado">(7), 2026, 12, 161, "Confirmación del cálculo")).resolves.toBeUndefined();
    expect(guardar).toHaveBeenCalledWith(rrhh, idDe<"Empleado">(7), 2026, 12, 161, "Confirmación del cálculo");
  });

  it("RN-LIQ-30: el motivo es obligatorio (corrección autorizada)", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarHoras({ guardar });
    await expect(caso(rrhh, idDe<"Empleado">(7), 2026, 12, 150, "  "))
      .rejects.toMatchObject({ codigo: "LIQ-MOTIVO-REQUERIDO" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("RN-LIQ-29: rechaza horas negativas o no exactas a dos decimales", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarHoras({ guardar });
    await expect(caso(rrhh, idDe<"Empleado">(7), 2026, 12, -1, "motivo")).rejects.toMatchObject({ codigo: "LIQ-HORAS-INVALIDAS" });
    await expect(caso(rrhh, idDe<"Empleado">(7), 2026, 12, 7.777, "motivo")).rejects.toMatchObject({ codigo: "LIQ-HORAS-INVALIDAS" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("RN-LIQ-32: sin horas:cargar no guarda", async () => {
    const guardar = vi.fn();
    const caso = crearGuardarHoras({ guardar });
    await expect(caso(unUsuario({ perfil: "FINANZAS" }), idDe<"Empleado">(7), 2026, 12, 160, "motivo"))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardar).not.toHaveBeenCalled();
  });
});
