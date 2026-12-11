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
  within(tabla).getByText("Sin alertas · Ver desglose").click();
  expect(within(tabla).getByText("Presentismo: Pendiente de decisión")).toBeVisible();
  expect(within(tabla).getByText(/19 trabajados de 22 programados/)).toBeVisible();
  expect(within(tabla).getByText(/Importe sugerido/)).toBeVisible();
  expect(within(tabla).getByRole("button", { name: "Aplicar presentismo" })).toBeVisible();
  expect(within(tabla).getByRole("button", { name: "Descartar presentismo" })).toBeVisible();
});
