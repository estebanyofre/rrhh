import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Label } from "./label";
import { MonthPicker } from "./MonthPicker";

/** ADR 0008 · TK-104: meses visibles como «Marzo 2027» y valor YYYY-MM en el formulario. */

describe("MonthPicker", () => {
  it("muestra «Marzo 2027» y entrega YYYY-MM en un campo oculto con el nombre del formulario", () => {
    render(
      <form>
        <Label htmlFor="periodo">Período</Label>
        <MonthPicker id="periodo" name="periodo" defaultValue="2027-03" />
      </form>,
    );

    const visible = screen.getByLabelText("Período");
    expect(visible).toHaveTextContent("Marzo 2027");
    expect(visible).toHaveAttribute("type", "button");

    const datos = new FormData(visible.closest("form")!);
    expect(datos.getAll("periodo")).toEqual(["2027-03"]);
  });

  it("muestra un texto de ayuda cuando está vacío y entrega vacío", () => {
    render(
      <form>
        <Label htmlFor="periodo">Período</Label>
        <MonthPicker id="periodo" name="periodo" />
      </form>,
    );

    const visible = screen.getByLabelText("Período");
    expect(visible).toHaveTextContent("Elegir mes");
    const datos = new FormData(visible.closest("form")!);
    expect(datos.get("periodo")).toBe("");
  });

  it("abre el selector, navega años y elige un mes", async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(
      <div>
        <Label htmlFor="periodo">Período</Label>
        <MonthPicker id="periodo" name="periodo" defaultValue="2027-03" onChange={alCambiar} />
      </div>,
    );

    const visible = screen.getByLabelText("Período");
    await usuario.click(visible);

    const dialogo = screen.getByRole("dialog", { name: "Selector de mes" });
    expect(within(dialogo).getByText("2027")).toBeInTheDocument();
    expect(within(dialogo).getByRole("button", { name: "Marzo de 2027" }))
      .toHaveAttribute("aria-pressed", "true");

    await usuario.click(within(dialogo).getByRole("button", { name: "Año anterior" }));
    expect(within(dialogo).getByText("2026")).toBeInTheDocument();
    await usuario.click(within(dialogo).getByRole("button", { name: "Año siguiente" }));
    expect(within(dialogo).getByText("2027")).toBeInTheDocument();

    await usuario.click(within(dialogo).getByRole("button", { name: "Abril de 2027" }));

    expect(screen.queryByRole("dialog", { name: "Selector de mes" })).not.toBeInTheDocument();
    expect(visible).toHaveTextContent("Abril 2027");
    expect((document.querySelector('input[name="periodo"]') as HTMLInputElement).value).toBe("2027-04");
    expect(alCambiar).toHaveBeenLastCalledWith("2027-04");
    expect(visible).toHaveFocus();
  });

  it("cierra el selector con Escape y devuelve el foco al control", async () => {
    const usuario = userEvent.setup();
    render(
      <div>
        <Label htmlFor="periodo">Período</Label>
        <MonthPicker id="periodo" name="periodo" defaultValue="2027-03" />
      </div>,
    );

    const visible = screen.getByLabelText("Período");
    await usuario.click(visible);
    expect(screen.getByRole("dialog", { name: "Selector de mes" })).toBeInTheDocument();

    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Selector de mes" })).not.toBeInTheDocument();
    expect(visible).toHaveFocus();
  });

  it("respeta min y max: deshabilita meses y años fuera de rango", async () => {
    const usuario = userEvent.setup();
    render(
      <div>
        <Label htmlFor="periodo">Período</Label>
        <MonthPicker
          id="periodo"
          name="periodo"
          defaultValue="2027-03"
          min="2027-02"
          max="2027-05"
        />
      </div>,
    );

    await usuario.click(screen.getByLabelText("Período"));
    const dialogo = screen.getByRole("dialog", { name: "Selector de mes" });
    expect(within(dialogo).getByRole("button", { name: "Enero de 2027" })).toBeDisabled();
    expect(within(dialogo).getByRole("button", { name: "Febrero de 2027" })).toBeEnabled();
    expect(within(dialogo).getByRole("button", { name: "Mayo de 2027" })).toBeEnabled();
    expect(within(dialogo).getByRole("button", { name: "Junio de 2027" })).toBeDisabled();
    expect(within(dialogo).getByRole("button", { name: "Año anterior" })).toBeDisabled();
    expect(within(dialogo).getByRole("button", { name: "Año siguiente" })).toBeDisabled();
  });

  it("funciona de forma controlada y refleja cambios externos del valor", async () => {
    function Controlado() {
      const [periodo, setPeriodo] = useState("2027-03");
      return (
        <div>
          <Label htmlFor="periodo">Período</Label>
          <MonthPicker id="periodo" name="periodo" value={periodo} onChange={setPeriodo} />
          <button type="button" onClick={() => setPeriodo("")}>Limpiar</button>
          <output>{periodo}</output>
        </div>
      );
    }
    const usuario = userEvent.setup();
    render(<Controlado />);

    const visible = screen.getByLabelText("Período");
    await usuario.click(visible);
    const dialogo = screen.getByRole("dialog", { name: "Selector de mes" });
    await usuario.click(within(dialogo).getByRole("button", { name: "Agosto de 2027" }));
    expect(visible).toHaveTextContent("Agosto 2027");
    expect(screen.getByRole("status")).toHaveTextContent("2027-08");

    await usuario.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(visible).toHaveTextContent("Elegir mes");
    expect((document.querySelector('input[name="periodo"]') as HTMLInputElement).value).toBe("");
  });

  it("pasa disabled, aria-label y aria-describedby y no abre si está deshabilitado", async () => {
    const usuario = userEvent.setup();
    render(
      <div>
        <MonthPicker
          id="periodo"
          name="periodo"
          disabled
          aria-label="Mes de referencia"
          aria-describedby="ayuda-periodo"
        />
        <p id="ayuda-periodo">Ayuda del período</p>
      </div>,
    );

    const visible = screen.getByLabelText("Mes de referencia");
    expect(visible).toBeDisabled();
    expect(visible).toHaveAccessibleDescription("Ayuda del período");
    await usuario.click(visible);
    expect(screen.queryByRole("dialog", { name: "Selector de mes" })).not.toBeInTheDocument();
  });
});
