import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PasosPlanilla, VistaPlanilla } from "./VistaPlanilla";

it("UC-30: muestra los totales, el borrador, los bloqueos y el desglose por empleado", () => {
  render(<>
    <PasosPlanilla estado="BORRADOR" />
    <VistaPlanilla planilla={{
      periodoId: 1, planillaId: 2, anio: 2050, mes: 4, estado: "BORRADOR",
      motivoDevolucion: null,
      pagadaEn: null,
      neto: 3050, netoRd: 3050, monotributo: 0, costo: 3050,
      empleados: 1, bloqueadas: 1, advertencias: 0, presentismosPendientes: 0,
      lineas: [{
        id: 1, empleadoId: 1, nombre: "Prueba, Ana", legajo: "001", unidadId: 1, unidad: "Operaciones", categoria: "Mensual",
        rd: 100, mt: 0, neto: 3050, netoRd: 3050, monotributo: 0,
        bruta: 3000, faltas: 0, aportes: 0, contribuciones: 0, ajustes: 50, costo: 3050,
        estado: "BLOQUEADA", alertas: ["FALTAS_PENDIENTES"], presentismo: null,
        detalles: [{ id: 1, descripcion: "Ajuste manual", importe: 50, tipo: "BONIFICACION", base: null, tasa: null, etapa: null, reglaBase: null, forma: null, vigenciaUsada: null, orden: 0 }],
      }],
    }} />
  </>);
  expect(screen.getByText("Borrador")).toHaveAttribute("aria-current", "step");
  expect(screen.getByText("Líneas bloqueadas: 1 · Con advertencia: 0")).toBeInTheDocument();
  const tabla = screen.getByRole("table", { name: "Líneas de planilla y desglose" });
  expect(within(tabla).getByRole("rowheader", { name: /Prueba, Ana/ })).toBeInTheDocument();
  const desglose = within(tabla).getByText("Bloqueada · Ver desglose");
  desglose.click();
  expect(within(tabla).getByText("Faltas pendientes de revisión")).toBeVisible();
  expect(within(tabla).getByText(/Ajuste manual:.*50,00/)).toBeVisible();
});

it("TK-103 · UC-30 · RN-LIQ-55: el detalle de pago de días especiales se ve en el desglose de la línea", () => {
  render(<VistaPlanilla planilla={{
    periodoId: 1, planillaId: 2, anio: 2026, mes: 12, estado: "BORRADOR",
    motivoDevolucion: null, pagadaEn: null,
    neto: 4040, netoRd: 4040, monotributo: 0, costo: 4380,
    empleados: 1, bloqueadas: 0, advertencias: 0, presentismosPendientes: 0,
    lineas: [{
      id: 1, empleadoId: 7, nombre: "Prueba, Ana", legajo: "001", unidadId: 1, unidad: "Operaciones", categoria: "Operario (hora)",
      rd: 100, mt: 0, neto: 4040, netoRd: 4040, monotributo: 0,
      bruta: 4040, faltas: 0, aportes: 0, contribuciones: 340, ajustes: 0, costo: 4380,
      estado: "OK", alertas: [], presentismo: null,
      detalles: [
        { id: 1, descripcion: "Adicional por feriado trabajado (8 h al 100 % · valor hora $ 5.000,00)", importe: 4000, tipo: "BONIFICACION", base: null, tasa: null, etapa: "BRUTO", reglaBase: null, forma: null, vigenciaUsada: null, orden: 0 },
        { id: 2, descripcion: "Día no laborable pago no trabajado (8 h al 100 % · valor hora $ 5.000,00)", importe: 4000, tipo: "BONIFICACION", base: null, tasa: null, etapa: "BRUTO", reglaBase: null, forma: null, vigenciaUsada: null, orden: 0 },
      ],
    }],
  }} />);
  const tabla = screen.getByRole("table", { name: "Líneas de planilla y desglose" });
  within(tabla).getByText(/Ver desglose/).click();
  expect(within(tabla).getByText(/Adicional por feriado trabajado \(8 h al 100 %/)).toBeVisible();
  expect(within(tabla).getByText(/Día no laborable pago no trabajado \(8 h al 100 %/)).toBeVisible();
});

it("TK-67: la alerta HORAS_EXTRA_SIN_DETALLE se muestra legible en el desglose", () => {
  render(<VistaPlanilla planilla={{
    periodoId: 1, planillaId: 2, anio: 2099, mes: 1, estado: "BORRADOR",
    motivoDevolucion: null, pagadaEn: null,
    neto: 1100, netoRd: 1100, monotributo: 0, costo: 1100,
    empleados: 1, bloqueadas: 0, advertencias: 1, presentismosPendientes: 0,
    lineas: [{
      id: 1, empleadoId: 7, nombre: "Prueba, Ana", legajo: "001", unidadId: 1, unidad: "Operaciones", categoria: "Mensual",
      rd: 100, mt: 0, neto: 1100, netoRd: 1100, monotributo: 0,
      bruta: 1100, faltas: 0, aportes: 0, contribuciones: 0, ajustes: 0, costo: 1100,
      estado: "ADVERTENCIA", alertas: ["HORAS_EXTRA_SIN_DETALLE"], presentismo: null,
      detalles: [],
    }],
  }} />);
  const tabla = screen.getByRole("table", { name: "Líneas de planilla y desglose" });
  within(tabla).getByText(/Ver desglose/).click();
  expect(within(tabla).getByText("Horas extra sin detalle")).toBeVisible();
  expect(within(tabla).queryByText("HORAS_EXTRA_SIN_DETALLE")).not.toBeInTheDocument();
});

it("UC-46 · RN-LIQ-39/41: muestra la propuesta de presentismo con sus botones de decisión", () => {
  const accionLinea = vi.fn(async () => ({}));
  const accionDecision = vi.fn(async () => ({}));
  render(<VistaPlanilla planilla={{
    periodoId: 1, planillaId: 2, anio: 2099, mes: 1, estado: "BORRADOR",
    motivoDevolucion: null, pagadaEn: null,
    neto: 1100, netoRd: 1100, monotributo: 0, costo: 1100,
    empleados: 1, bloqueadas: 0, advertencias: 0, presentismosPendientes: 1,
    lineas: [{
      id: 1, empleadoId: 7, nombre: "Prueba, Ana", legajo: "001", unidadId: 1, unidad: "Operaciones", categoria: "Mensual",
      rd: 100, mt: 0, neto: 1100, netoRd: 1100, monotributo: 0,
      bruta: 1100, faltas: 0, aportes: 0, contribuciones: 0, ajustes: 0, costo: 1100,
      estado: "OK", alertas: [],
      presentismo: {
        estado: "PENDIENTE", forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: 100_000,
        vigenciaUsada: "2099-01-01", faltasInjustificadas: 0, faltasJustificadas: 3,
        diasProgramados: 22, diasTrabajados: 19, importeCentavos: 86_364, avisado: false,
      },
      detalles: [],
    }],
  }} edicion={{ accion: accionLinea, formas: [] }} decisionPresentismo={accionDecision} />);
  expect(screen.getByText(/Presentismos por decidir: 1/)).toBeInTheDocument();
  const tabla = screen.getByRole("table", { name: "Líneas de planilla y desglose" });
  within(tabla).getByText(/Ver desglose/).click();
  expect(within(tabla).getByText("Presentismo: Pendiente de decisión")).toBeVisible();
  expect(within(tabla).getByText(/19 trabajados de 22 programados/)).toBeVisible();
  expect(within(tabla).getByText(/Importe sugerido/)).toBeVisible();
  // TK-67: con reducción sugerida se ofrece aplicar la reducción o pagar íntegro.
  expect(within(tabla).getByRole("button", { name: "Aplicar reducción" })).toBeVisible();
  expect(within(tabla).getByRole("button", { name: "Pagar íntegro" })).toBeVisible();
  expect(within(tabla).getByRole("button", { name: "Descartar presentismo" })).toBeVisible();
});

it("TK-67: la fila muestra en rojo «Revisar presentismo» sin abrir el desglose", () => {
  render(<VistaPlanilla planilla={{
    periodoId: 1, planillaId: 2, anio: 2099, mes: 1, estado: "BORRADOR",
    motivoDevolucion: null, pagadaEn: null,
    neto: 1100, netoRd: 1100, monotributo: 0, costo: 1100,
    empleados: 1, bloqueadas: 0, advertencias: 0, presentismosPendientes: 1,
    lineas: [{
      id: 1, empleadoId: 7, nombre: "Prueba, Ana", legajo: "001", unidadId: 1, unidad: "Operaciones", categoria: "Mensual",
      rd: 100, mt: 0, neto: 1100, netoRd: 1100, monotributo: 0,
      bruta: 1100, faltas: 0, aportes: 0, contribuciones: 0, ajustes: 0, costo: 1100,
      estado: "OK", alertas: [],
      presentismo: {
        estado: "PENDIENTE", forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: 100_000,
        vigenciaUsada: "2099-01-01", efecto: "PRORRATEO", prorrateoPor: "HORAS", criterio: "CONFIRMADO",
        faltasInjustificadas: 1, faltasJustificadas: 2, faltasPendientes: 1,
        diasProgramados: 20, diasTrabajados: 19,
        minutosProgramados: 12_000, minutosTrabajados: 11_340, incidenciasMinutos: 60,
        importeLlenoCentavos: 100_000, importeAplicadoCentavos: null,
        importeCentavos: 94_500, avisado: false,
      },
      detalles: [],
    }],
  }} edicion={{ accion: vi.fn(async () => ({})), formas: [] }}
    decisionPresentismo={vi.fn(async () => ({}))} />);
  const tabla = screen.getByRole("table", { name: "Líneas de planilla y desglose" });
  const alerta = within(tabla).getByText("Revisar presentismo");
  expect(alerta).toBeVisible();
  expect(alerta).toHaveClass(/text-destructive|text-red/);

  within(tabla).getByText(/Ver desglose/).click();
  expect(within(tabla).getByText(/1 injustificada/)).toBeVisible();
  expect(within(tabla).getByText(/2 justificadas/)).toBeVisible();
  expect(within(tabla).getByText(/1 pendiente/)).toBeVisible();
  expect(within(tabla).getByText(/Premio completo/)).toBeVisible();
  expect(within(tabla).getByText(/11\.340 trabajados de 12\.000 programados/)).toBeVisible();
  expect(within(tabla).getByRole("button", { name: "Pagar íntegro" })).toBeVisible();
});

it("TK-67: prorrateo por horas sin jornada muestra revisión por falta de datos y no una reducción inventada", () => {
  render(<VistaPlanilla planilla={{
    periodoId: 1, planillaId: 2, anio: 2099, mes: 1, estado: "BORRADOR",
    motivoDevolucion: null, pagadaEn: null,
    neto: 1100, netoRd: 1100, monotributo: 0, costo: 1100,
    empleados: 1, bloqueadas: 0, advertencias: 0, presentismosPendientes: 1,
    lineas: [{
      id: 1, empleadoId: 7, nombre: "Prueba, Ana", legajo: "001", unidadId: 1, unidad: "Operaciones", categoria: "Mensual",
      rd: 100, mt: 0, neto: 1100, netoRd: 1100, monotributo: 0,
      bruta: 1100, faltas: 0, aportes: 0, contribuciones: 0, ajustes: 0, costo: 1100,
      estado: "OK", alertas: [],
      presentismo: {
        estado: "PENDIENTE", forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: 100_000,
        vigenciaUsada: "2099-01-01", efecto: "PRORRATEO", prorrateoPor: "HORAS", criterio: "CONFIRMADO",
        faltasInjustificadas: 1, faltasJustificadas: 0, faltasPendientes: 0,
        diasProgramados: 20, diasTrabajados: 19,
        minutosProgramados: 0, minutosTrabajados: 0, incidenciasMinutos: 60, datosInsuficientes: true,
        importeLlenoCentavos: 100_000, importeAplicadoCentavos: null,
        importeCentavos: 100_000, avisado: false,
      },
      detalles: [],
    }],
  }} edicion={{ accion: vi.fn(async () => ({})), formas: [] }}
    decisionPresentismo={vi.fn(async () => ({}))} />);
  const tabla = screen.getByRole("table", { name: "Líneas de planilla y desglose" });
  expect(within(tabla).getByText("Revisar presentismo")).toBeVisible();
  within(tabla).getByText(/Ver desglose/).click();
  expect(within(tabla).getByText(/Sin datos de jornada para prorratear por horas/)).toBeVisible();
  expect(within(tabla).getByRole("button", { name: "Pagar íntegro" })).toBeVisible();
  expect(within(tabla).queryByRole("button", { name: "Aplicar reducción" })).not.toBeInTheDocument();
});

it("TK-67: el pago íntegro decidido se muestra como tal y se puede revertir", () => {
  render(<VistaPlanilla planilla={{
    periodoId: 1, planillaId: 2, anio: 2099, mes: 1, estado: "BORRADOR",
    motivoDevolucion: null, pagadaEn: null,
    neto: 1100, netoRd: 1100, monotributo: 0, costo: 1100,
    empleados: 1, bloqueadas: 0, advertencias: 0, presentismosPendientes: 0,
    lineas: [{
      id: 1, empleadoId: 7, nombre: "Prueba, Ana", legajo: "001", unidadId: 1, unidad: "Operaciones", categoria: "Mensual",
      rd: 100, mt: 0, neto: 1100, netoRd: 1100, monotributo: 0,
      bruta: 1100, faltas: 0, aportes: 0, contribuciones: 0, ajustes: 0, costo: 1100,
      estado: "OK", alertas: [],
      presentismo: {
        estado: "APLICADO", forma: "FIJO", base: "SALARIO_BASICO", tasa: null, montoCentavos: 100_000,
        vigenciaUsada: "2099-01-01", efecto: "PRORRATEO", prorrateoPor: "DIAS", criterio: "CONFIRMADO",
        faltasInjustificadas: 1, faltasJustificadas: 0, faltasPendientes: 0,
        diasProgramados: 20, diasTrabajados: 19,
        importeLlenoCentavos: 100_000, importeAplicadoCentavos: 100_000,
        importeCentavos: 95_000, avisado: false,
      },
      detalles: [],
    }],
  }} edicion={{ accion: vi.fn(async () => ({})), formas: [] }}
    decisionPresentismo={vi.fn(async () => ({}))} />);
  const tabla = screen.getByRole("table", { name: "Líneas de planilla y desglose" });
  expect(within(tabla).queryByText("Revisar presentismo")).not.toBeInTheDocument();
  within(tabla).getByText(/Ver desglose/).click();
  expect(within(tabla).getByText("Presentismo: Pagado íntegro")).toBeVisible();
  expect(within(tabla).getByRole("button", { name: "Revertir presentismo" })).toBeVisible();
});
