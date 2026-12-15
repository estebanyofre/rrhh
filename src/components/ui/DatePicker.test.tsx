import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { DatePicker } from "./DatePicker";
import { Label } from "./label";

/** ADR 0008 · TK-104: fechas visibles e ingresadas como DD/MM/AAAA, ISO en el formulario. */

describe("DatePicker", () => {
  it("muestra DD/MM/AAAA y entrega ISO en un campo oculto con el nombre del formulario", () => {
    render(
      <form>
        <Label htmlFor="fecha-entrega">Fecha</Label>
        <DatePicker id="fecha-entrega" name="fecha" defaultValue="2026-09-08" />
      </form>,
    );

    const visible = screen.getByLabelText("Fecha") as HTMLInputElement;
    expect(visible.value).toBe("08/09/2026");
    expect(visible.placeholder).toBe("DD/MM/AAAA");
    expect(visible).toHaveAttribute("inputmode", "numeric");
    expect(visible).not.toHaveAttribute("name");

    const datos = new FormData(visible.closest("form")!);
    expect(datos.getAll("fecha")).toEqual(["2026-09-08"]);
  });

  it("enmascara al escribir solo dígitos y avisa el valor ISO al cambiar", async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(
      <div>
        <Label htmlFor="fecha">Fecha</Label>
        <DatePicker id="fecha" name="fecha" onChange={alCambiar} />
      </div>,
    );

    const visible = screen.getByLabelText("Fecha") as HTMLInputElement;
    await usuario.type(visible, "08122026");

    expect(visible.value).toBe("08/12/2026");
    expect((document.querySelector('input[name="fecha"]') as HTMLInputElement).value).toBe("2026-12-08");
    expect(alCambiar).toHaveBeenLastCalledWith("2026-12-08");
  });

  it("normaliza una fecha pegada con separadores y acepta pegar ISO", async () => {
    const usuario = userEvent.setup();
    render(
      <div>
        <Label htmlFor="fecha">Fecha</Label>
        <DatePicker id="fecha" name="fecha" />
      </div>,
    );

    const visible = screen.getByLabelText("Fecha") as HTMLInputElement;
    await usuario.click(visible);
    await usuario.paste("8/9/2026");
    expect(visible.value).toBe("08/09/2026");

    await usuario.clear(visible);
    await usuario.paste("2026-09-08");
    expect(visible.value).toBe("08/09/2026");
    expect((document.querySelector('input[name="fecha"]') as HTMLInputElement).value).toBe("2026-09-08");
  });

  it("rechaza fechas imposibles sin entregar ISO y lo marca inválido", async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(
      <div>
        <Label htmlFor="fecha">Fecha</Label>
        <DatePicker id="fecha" name="fecha" required onChange={alCambiar} />
      </div>,
    );

    const visible = screen.getByLabelText("Fecha") as HTMLInputElement;
    await usuario.type(visible, "29022027");

    expect(visible.value).toBe("29/02/2027");
    expect(visible).toHaveAttribute("aria-invalid", "true");
    expect((document.querySelector('input[name="fecha"]') as HTMLInputElement).value).toBe("");
    expect(alCambiar).toHaveBeenLastCalledWith("");
    expect(visible.validationMessage).toMatch(/DD\/MM\/AAAA/);
    expect(visible.checkValidity()).toBe(false);
  });

  it("acepta el 29 de febrero de un año bisiesto", async () => {
    const usuario = userEvent.setup();
    render(
      <div>
        <Label htmlFor="fecha">Fecha</Label>
        <DatePicker id="fecha" name="fecha" />
      </div>,
    );

    const visible = screen.getByLabelText("Fecha") as HTMLInputElement;
    await usuario.type(visible, "29022028");

    expect(visible.value).toBe("29/02/2028");
    expect(visible).not.toHaveAttribute("aria-invalid", "true");
    expect(visible.checkValidity()).toBe(true);
    expect((document.querySelector('input[name="fecha"]') as HTMLInputElement).value).toBe("2028-02-29");
  });

  it("abre un calendario en español, navega meses y elige un día", async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(
      <div>
        <Label htmlFor="fecha">Fecha</Label>
        <DatePicker id="fecha" name="fecha" defaultValue="2026-09-08" onChange={alCambiar} />
      </div>,
    );

    const visible = screen.getByLabelText("Fecha") as HTMLInputElement;
    await usuario.click(screen.getByRole("button", { name: "Abrir calendario" }));

    const dialogo = screen.getByRole("dialog", { name: "Calendario" });
    expect(within(dialogo).getByText("Septiembre 2026")).toBeInTheDocument();
    expect(within(dialogo).getByRole("button", { name: "8 de septiembre de 2026" }))
      .toHaveAttribute("aria-pressed", "true");
    expect(within(dialogo).getByRole("button", { name: "8 de septiembre de 2026" })).toHaveFocus();

    await usuario.click(within(dialogo).getByRole("button", { name: "Mes siguiente" }));
    expect(within(dialogo).getByText("Octubre 2026")).toBeInTheDocument();
    await usuario.click(within(dialogo).getByRole("button", { name: "Mes anterior" }));
    await usuario.click(within(dialogo).getByRole("button", { name: "Mes anterior" }));
    expect(within(dialogo).getByText("Agosto 2026")).toBeInTheDocument();
    await usuario.click(within(dialogo).getByRole("button", { name: "Mes siguiente" }));

    await usuario.click(within(dialogo).getByRole("button", { name: "15 de septiembre de 2026" }));

    expect(screen.queryByRole("dialog", { name: "Calendario" })).not.toBeInTheDocument();
    expect(visible.value).toBe("15/09/2026");
    expect((document.querySelector('input[name="fecha"]') as HTMLInputElement).value).toBe("2026-09-15");
    expect(alCambiar).toHaveBeenLastCalledWith("2026-09-15");
    expect(visible).toHaveFocus();
  });

  it("cierra el calendario con Escape y devuelve el foco al campo", async () => {
    const usuario = userEvent.setup();
    render(
      <div>
        <Label htmlFor="fecha">Fecha</Label>
        <DatePicker id="fecha" name="fecha" defaultValue="2026-09-08" />
      </div>,
    );

    const visible = screen.getByLabelText("Fecha") as HTMLInputElement;
    await usuario.click(screen.getByRole("button", { name: "Abrir calendario" }));
    expect(screen.getByRole("dialog", { name: "Calendario" })).toBeInTheDocument();

    await usuario.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Calendario" })).not.toBeInTheDocument();
    expect(visible).toHaveFocus();
  });

  it("respeta min y max: deshabilita días fuera de rango y marca el texto fuera de rango", async () => {
    const usuario = userEvent.setup();
    render(
      <div>
        <Label htmlFor="fecha">Fecha</Label>
        <DatePicker
          id="fecha"
          name="fecha"
          defaultValue="2026-09-08"
          min="2026-09-10"
          max="2026-09-20"
        />
      </div>,
    );

    const visible = screen.getByLabelText("Fecha") as HTMLInputElement;
    expect(visible.checkValidity()).toBe(false);
    expect(visible.validationMessage).toMatch(/10\/09\/2026/);

    await usuario.click(screen.getByRole("button", { name: "Abrir calendario" }));
    const dialogo = screen.getByRole("dialog", { name: "Calendario" });
    expect(within(dialogo).getByRole("button", { name: "9 de septiembre de 2026" })).toBeDisabled();
    expect(within(dialogo).getByRole("button", { name: "10 de septiembre de 2026" })).toBeEnabled();
    expect(within(dialogo).getByRole("button", { name: "20 de septiembre de 2026" })).toBeEnabled();
    expect(within(dialogo).getByRole("button", { name: "21 de septiembre de 2026" })).toBeDisabled();

    await usuario.click(within(dialogo).getByRole("button", { name: "20 de septiembre de 2026" }));
    expect(visible.value).toBe("20/09/2026");
    expect(visible.checkValidity()).toBe(true);
  });

  it("funciona de forma controlada y refleja cambios externos del valor", async () => {
    function Controlado() {
      const [fecha, setFecha] = useState("2026-09-08");
      return (
        <div>
          <Label htmlFor="fecha">Fecha</Label>
          <DatePicker id="fecha" name="fecha" value={fecha} onChange={setFecha} />
          <button type="button" onClick={() => setFecha("")}>Limpiar</button>
          <output>{fecha}</output>
        </div>
      );
    }
    const usuario = userEvent.setup();
    render(<Controlado />);

    const visible = screen.getByLabelText("Fecha") as HTMLInputElement;
    await usuario.clear(visible);
    await usuario.type(visible, "01102026");
    expect(visible.value).toBe("01/10/2026");
    expect(screen.getByRole("status")).toHaveTextContent("2026-10-01");

    await usuario.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(visible.value).toBe("");
    expect((document.querySelector('input[name="fecha"]') as HTMLInputElement).value).toBe("");
  });

  it("pasa disabled, required, aria-label y aria-describedby a los controles", async () => {
    const usuario = userEvent.setup();
    const { rerender } = render(
      <div>
        <DatePicker
          id="fecha"
          name="fecha"
          required
          disabled
          aria-label="Fecha de devolución"
          aria-describedby="ayuda-fecha"
        />
        <p id="ayuda-fecha">Ayuda</p>
      </div>,
    );

    const visible = screen.getByLabelText("Fecha de devolución") as HTMLInputElement;
    expect(visible).toBeRequired();
    expect(visible).toBeDisabled();
    expect(visible).toHaveAccessibleDescription("Ayuda");
    expect(screen.getByRole("button", { name: "Abrir calendario" })).toBeDisabled();
    await usuario.click(screen.getByRole("button", { name: "Abrir calendario" }));
    expect(screen.queryByRole("dialog", { name: "Calendario" })).not.toBeInTheDocument();

    rerender(
      <div>
        <Label htmlFor="fecha">Fecha</Label>
        <DatePicker id="fecha" name="fecha" value="2027-01-05" onChange={() => {}} />
      </div>,
    );
    expect((screen.getByLabelText("Fecha") as HTMLInputElement).value).toBe("05/01/2027");
  });
});
