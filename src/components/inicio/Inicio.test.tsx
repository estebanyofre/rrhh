import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { Inicio } from "./Inicio";

describe("Inicio", () => {
  it("T6.2: el jefe ve su tendencia de ausentismo y no el costo laboral", () => {
    render(<Inicio usuario={unUsuario({ perfil: "JEFE_UNIDAD" })} mes="2024-02" unidad={null}
      datos={{ unidades: [{ id: 1, nombre: "Operaciones" }], serie: [], distribucion: [], proximos: [],
        planilla: null, faltasPendientes: 2, vacacionesPendientes: 0, pagoIncompleto: [],
        saldosPendientes: null, umbral: 3,
        indicadores: { serie: [{ mes: "2024-01-01", costo: null, ausentismo: 2 },
          { mes: "2024-02-01", costo: null, ausentismo: 3 }], masa: [] } }} />);
    expect(screen.getByText("3 %")).toBeInTheDocument();
    expect(screen.getByText("+1 pp")).toBeInTheDocument();
    expect(screen.queryByText("Costo laboral del período")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "2 faltas por revisar" })).toHaveAttribute(
      "href", "/disciplina/faltas?mes=2024-02&estado=PENDIENTE_REVISION",
    );
  });

  it("T6.2: Finanzas ve costo, planilla y próximos eventos sin pendientes disciplinarios", () => {
    render(<Inicio usuario={unUsuario({ perfil: "FINANZAS" })} mes="2024-02" unidad={null}
      datos={{ unidades: [{ id: 1, nombre: "Operaciones" }], serie: [], distribucion: [],
        proximos: [{ tipo: "VACACIONES", fecha: "2024-02-29", nombre: "Ana Paz" }],
        planilla: { id: 42, estado: "ENVIADA_A_FINANZAS", bloqueadas: 0 },
        faltasPendientes: null, vacacionesPendientes: null, pagoIncompleto: [], saldosPendientes: null, umbral: 3,
        indicadores: { serie: [{ mes: "2024-02-01", costo: 1000, ausentismo: null }], masa: [{ id: 1, costo: null }] } }} />);
    expect(screen.getByText("Costo laboral del período")).toBeInTheDocument();
    expect(screen.queryByText("Ausentismo")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Planilla del período" })).toHaveAttribute("href", "/liquidacion/planillas/42");
    expect(screen.getByText(/Ana Paz.*Comienzan sus vacaciones/)).toBeInTheDocument();
    expect(screen.getByText("Operaciones: —")).toBeInTheDocument();
  });

  it("T6.2: un empleado ve sus vacaciones, faltas y recibos en lugar del panel de la empresa", () => {
    render(<Inicio usuario={{ ...unUsuario({ perfil: "EMPLEADO" }), empleadoId: 1 as NonNullable<ReturnType<typeof unUsuario>["empleadoId"]> }}
      personal={{ saldo: 8, solicitudes: [], faltas: [
        { id: "2", titulo: "Falta", desde: "2024-02-29", estado: "SIN_JUSTIFICAR" },
      ], recibos: [] }} />);
    expect(screen.getByText("8 días disponibles")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Justificar" })).toHaveAttribute("href", "/disciplina/faltas/2");
    expect(screen.getByRole("link", { name: "Mis recibos" })).toHaveAttribute("href", "/miperfil/recibos");
    expect(screen.queryByText("Pendientes de acción")).not.toBeInTheDocument();
  });
  it("UC-01: saluda a la persona y muestra su perfil", () => {
    render(<Inicio usuario={unUsuario({ perfil: "RRHH" })} />);

    expect(screen.getByRole("heading", { name: /Usuario/ })).toBeInTheDocument();
    expect(screen.getByText("Recursos Humanos")).toBeInTheDocument();
  });

  it("RN-AUT-03: sin permiso de organización no ofrece unidades", () => {
    render(<Inicio usuario={unUsuario({ perfil: "EMPLEADO" })} />);

    expect(screen.queryByRole("link", { name: /Unidades de negocio/ })).not.toBeInTheDocument();
  });

  it("muestra el acceso a las unidades cuando el perfil puede administrarlas", () => {
    render(<Inicio usuario={unUsuario({ perfil: "ADMIN" })} />);

    expect(screen.getByRole("link", { name: /Unidades de negocio/ })).toHaveAttribute(
      "href",
      "/administracion/unidades",
    );
  });
});
