import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import type { OpcionesEntrega } from "@/application/entregas/ConsultarEntregas";
import { FormularioEntrega } from "./FormularioEntrega";

const opciones: OpcionesEntrega = {
  empleadoId: idDe<"Empleado">(7),
  nombreCompleto: "Ana Entregas",
  fechaEgreso: null,
  depositos: [
    { id: 1, codigo: "CEN", nombre: "Central", activo: true },
    { id: 2, codigo: "TAL", nombre: "Taller", activo: true },
  ],
  articulos: [{
    id: 3, nombre: "Botines", unidadMedida: "PARES", seguimiento: "CANTIDAD",
    requiereDevolucion: true, renovacionMeses: 3,
    variantes: [{ id: 41, codigo: "41" }, { id: 42, codigo: "42" }],
    saldos: [
      { depositoId: 1, varianteId: 42, cantidad: 1 },
      { depositoId: 2, varianteId: 42, cantidad: 3 },
    ],
    proximaRenovacionAnterior: "2026-06-10",
  }],
  equiposDisponibles: [],
  documentos: [],
};

describe("UC-49: el formulario de entrega muestra saldo y renovación", () => {
  it("precarga la fecha de hoy y permite elegir depósito y talle", async () => {
    const usuario = userEvent.setup();
    render(<FormularioEntrega accion={vi.fn(async () => ({}))} opciones={opciones}
      claveIdempotencia="clave-1" fechaHoy="2026-03-10" cancelarHref="/personal/empleados/7" />);
    expect(screen.getByDisplayValue("10/03/2026")).toBeInTheDocument();
    expect(screen.getByLabelText("Fecha")).toHaveAttribute("type", "text");
    expect(document.querySelector('input[name="fecha"]')).toHaveValue("2026-03-10");
    await usuario.selectOptions(screen.getByLabelText("Talle o número"), "42");
    expect(screen.getByText(/Saldo en el depósito:/)).toHaveTextContent("1");
    await usuario.selectOptions(screen.getByLabelText("Depósito"), "2");
    expect(screen.getByText(/Saldo en el depósito:/)).toHaveTextContent("3");
  });

  it("RN-EQU-09: el reemplazo muestra la fecha original y reiniciar desactivado", async () => {
    const usuario = userEvent.setup();
    render(<FormularioEntrega accion={vi.fn(async () => ({}))} opciones={opciones}
      claveIdempotencia="clave-1" fechaHoy="2026-04-20" cancelarHref="/personal/empleados/7" />);
    await usuario.selectOptions(screen.getByLabelText("Tipo de entrega"), "REEMPLAZO_ANTICIPADO");
    expect(screen.getByText(/Renovación vigente:/)).toBeInTheDocument();
    const reiniciar = screen.getByLabelText(/Reiniciar plazo/);
    expect(reiniciar).not.toBeChecked();
    expect(screen.getByText(/Próxima renovación:/)).toHaveTextContent("10/06/2026");
    await usuario.click(reiniciar);
    expect(screen.getByText(/Próxima renovación:/)).toHaveTextContent("20/07/2026");
  });
});
