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

  it("RN-AUT-03: sin horas:cargar no consulta el detalle", async () => {
    const datosPeriodo = vi.fn();
    const caso = crearConsultarDetalleHoras({ datosPeriodo, horariosDeEmpleado: vi.fn(), recargosVigentes: vi.fn() });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), idDe<"Empleado">(7), 2026, 12))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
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
