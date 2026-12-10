import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { ResultadoBusquedaEmpleados } from "@/application/personal/BuscarEmpleados";
import { BuscadorEmpleado, type BuscarEmpleadosFn } from "./BuscadorEmpleado";

const ana = { id: "9", legajo: "0042", apellido: "Paz", nombres: "Ana" };
const bruno = { id: "10", legajo: "0043", apellido: "Ríos", nombres: "Bruno" };

function resultado(resultados: typeof ana[], pagina = 1, total = resultados.length): ResultadoBusquedaEmpleados {
  return { resultados, total, pagina, paginas: Math.max(1, Math.ceil(total / 10)) };
}

function diferido<T>() {
  let resolver!: (valor: T) => void;
  const promesa = new Promise<T>((resolve) => { resolver = resolve; });
  return { promesa, resolver };
}

it("M1.1: busca con coincidencias parciales y permite elegir con teclado; el id viaja en el campo del formulario", async () => {
  const usuario = userEvent.setup();
  const buscar: BuscarEmpleadosFn = vi.fn(async () => resultado([ana, bruno]));
  const { container } = render(
    <form>
      <BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />
    </form>,
  );
  const entrada = screen.getByLabelText("Empleado");

  await usuario.type(entrada, "ana");
  const opcion = await screen.findByRole("option", { name: /Paz, Ana.*0042/ });
  expect(opcion).toBeInTheDocument();
  expect(buscar).toHaveBeenCalledWith("ana", 1, expect.any(AbortSignal));

  await usuario.keyboard("{ArrowDown}{Enter}");
  expect(screen.getByText(/Seleccionado: Paz, Ana · Legajo 0042/)).toBeInTheDocument();
  expect(container.querySelector<HTMLInputElement>('input[name="empleado"]')?.value).toBe("9");
  expect(entrada).toHaveValue("Paz, Ana · Legajo 0042");
});

it("M1.1: mientras busca muestra la carga y después anuncia que no hay coincidencias", async () => {
  const usuario = userEvent.setup();
  const pendiente = diferido<ResultadoBusquedaEmpleados>();
  const buscar: BuscarEmpleadosFn = vi.fn(() => pendiente.promesa);
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);

  await usuario.type(screen.getByLabelText("Empleado"), "zz");
  expect(await screen.findByText(/Buscando/)).toBeInTheDocument();

  pendiente.resolver(resultado([]));
  expect(await screen.findByText(/Sin coincidencias para «zz»/)).toBeInTheDocument();
});

it("M1.1: ante un error de búsqueda ofrece reintentar y vuelve a buscar", async () => {
  const usuario = userEvent.setup();
  const buscar: BuscarEmpleadosFn = vi
    .fn()
    .mockRejectedValueOnce(new Error("red"))
    .mockResolvedValue(resultado([ana]));
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);

  await usuario.type(screen.getByLabelText("Empleado"), "ana");
  expect(await screen.findByText(/No se pudo buscar/)).toBeInTheDocument();

  // Reintentar se alcanza por teclado: Tab no debe desmontar el panel.
  await usuario.tab();
  expect(screen.getByRole("button", { name: "Limpiar búsqueda" })).toHaveFocus();
  await usuario.tab();
  expect(screen.getByRole("button", { name: "Reintentar" })).toHaveFocus();
  await usuario.keyboard("{Enter}");
  expect(await screen.findByRole("option", { name: /Paz, Ana/ })).toBeInTheDocument();
});

it("M1.1: una respuesta tardía no reemplaza los resultados de una búsqueda más reciente", async () => {
  const usuario = userEvent.setup();
  const tardia = diferido<ResultadoBusquedaEmpleados>();
  const buscar: BuscarEmpleadosFn = vi.fn(async (termino: string) =>
    termino === "a" ? tardia.promesa : resultado([ana]));
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);
  const entrada = screen.getByLabelText("Empleado");

  await usuario.type(entrada, "a");
  await waitFor(() => expect(buscar).toHaveBeenCalledWith("a", 1, expect.any(AbortSignal)));
  await usuario.type(entrada, "n");
  expect(await screen.findByRole("option", { name: /Paz, Ana/ })).toBeInTheDocument();

  tardia.resolver(resultado([bruno]));
  await waitFor(() => expect(screen.queryByRole("option", { name: /Ríos, Bruno/ })).not.toBeInTheDocument());
  expect(screen.getByRole("option", { name: /Paz, Ana/ })).toBeInTheDocument();
});

it("M1.1: limpiar borra el texto y la selección actual", async () => {
  const usuario = userEvent.setup();
  const buscar: BuscarEmpleadosFn = vi.fn(async () => resultado([ana]));
  const { container } = render(
    <BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />,
  );
  const entrada = screen.getByLabelText("Empleado");

  await usuario.type(entrada, "ana");
  await usuario.click(await screen.findByRole("option", { name: /Paz, Ana/ }));
  expect(container.querySelector<HTMLInputElement>('input[name="empleado"]')?.value).toBe("9");

  await usuario.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
  expect(entrada).toHaveValue("");
  expect(container.querySelector<HTMLInputElement>('input[name="empleado"]')?.value).toBe("");
  expect(screen.queryByText(/Seleccionado:/)).not.toBeInTheDocument();
});

it("M1.1: pagina cuando hay más coincidencias que el tamaño de página", async () => {
  const usuario = userEvent.setup();
  const buscar: BuscarEmpleadosFn = vi.fn(async (_termino: string, pagina: number) =>
    pagina === 1 ? resultado([ana], 1, 11) : resultado([bruno], 2, 11));
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);

  await usuario.type(screen.getByLabelText("Empleado"), "a");
  expect(await screen.findByRole("option", { name: /Paz, Ana/ })).toBeInTheDocument();
  expect(screen.getByText(/Página 1 de 2/)).toBeInTheDocument();

  await usuario.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(await screen.findByRole("option", { name: /Ríos, Bruno/ })).toBeInTheDocument();
  expect(buscar).toHaveBeenCalledWith("a", 2, expect.any(AbortSignal));
});

it("M1.1: escribir sin elegir no es una selección válida; elegirla sí lo es", async () => {
  const usuario = userEvent.setup();
  const buscar: BuscarEmpleadosFn = vi.fn(async () => resultado([ana]));
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);
  const entrada = screen.getByLabelText<HTMLInputElement>("Empleado");

  await usuario.type(entrada, "ana");
  await screen.findByRole("option", { name: /Paz, Ana/ });
  expect(entrada.validity.valid).toBe(false);

  await usuario.keyboard("{ArrowDown}{Enter}");
  await waitFor(() => expect(entrada.validity.valid).toBe(true));
});

it("M1.1 (revisión): al cambiar el texto las opciones de la consulta anterior desaparecen de inmediato", async () => {
  const usuario = userEvent.setup();
  const buscar: BuscarEmpleadosFn = vi.fn(async () => resultado([ana]));
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);
  const entrada = screen.getByLabelText("Empleado");

  await usuario.type(entrada, "ana");
  expect(await screen.findByRole("option", { name: /Paz, Ana/ })).toBeInTheDocument();

  // Cambio sincrónico: todavía no venció el debounce de la búsqueda nueva.
  fireEvent.change(entrada, { target: { value: "anab" } });
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
});

it("M1.1 (revisión): una respuesta que llega durante el debounce ya no se muestra ni se puede elegir", async () => {
  const usuario = userEvent.setup();
  const tardia = diferido<ResultadoBusquedaEmpleados>();
  const buscar: BuscarEmpleadosFn = vi.fn(async (termino: string) =>
    termino === "a" ? tardia.promesa : resultado([ana]));
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);
  const entrada = screen.getByLabelText("Empleado");

  await usuario.type(entrada, "a");
  await waitFor(() => expect(buscar).toHaveBeenCalledWith("a", 1, expect.any(AbortSignal)));

  // Nuevo texto: empieza otro debounce. La respuesta anterior llega en esa ventana.
  fireEvent.change(entrada, { target: { value: "an" } });
  await act(async () => { tardia.resolver(resultado([bruno])); });
  expect(screen.queryByRole("option", { name: /Ríos, Bruno/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("option")).not.toBeInTheDocument();

  expect(await screen.findByRole("option", { name: /Paz, Ana/ })).toBeInTheDocument();
});

it("M1.1 (revisión): Tab alcanza Siguiente con el panel abierto y permite cambiar de página con teclado", async () => {
  const usuario = userEvent.setup();
  const buscar: BuscarEmpleadosFn = vi.fn(async (_termino: string, pagina: number) =>
    pagina === 1 ? resultado([ana], 1, 11) : resultado([bruno], 2, 11));
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);
  const entrada = screen.getByLabelText("Empleado");

  await usuario.type(entrada, "a");
  expect(await screen.findByRole("option", { name: /Paz, Ana/ })).toBeInTheDocument();

  await usuario.tab();
  expect(screen.getByRole("button", { name: "Limpiar búsqueda" })).toHaveFocus();
  await usuario.tab();
  expect(screen.getByRole("button", { name: "Siguiente" })).toHaveFocus();
  expect(screen.getByText(/Página 1 de 2/)).toBeInTheDocument();

  await usuario.keyboard("{Enter}");
  expect(await screen.findByRole("option", { name: /Ríos, Bruno/ })).toBeInTheDocument();
  expect(screen.getByText(/Página 2 de 2/)).toBeInTheDocument();
  expect(buscar).toHaveBeenCalledWith("a", 2, expect.any(AbortSignal));
});

it("M1.1 (revisión): aria-controls solo nombra a la lista cuando existe en el DOM", async () => {
  const usuario = userEvent.setup();
  const pendiente = diferido<ResultadoBusquedaEmpleados>();
  const buscar: BuscarEmpleadosFn = vi.fn(() => pendiente.promesa);
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);
  const entrada = screen.getByLabelText("Empleado");

  await usuario.type(entrada, "ana");
  expect(await screen.findByText(/Buscando/)).toBeInTheDocument();
  expect(entrada.getAttribute("aria-controls")).toBeNull();

  await act(async () => { pendiente.resolver(resultado([ana])); });
  expect(await screen.findByRole("option", { name: /Paz, Ana/ })).toBeInTheDocument();
  expect(entrada.getAttribute("aria-controls")).toBe("empleado-resultados");
  expect(document.getElementById("empleado-resultados")).toHaveAttribute("role", "listbox");
  // En navegadores reales la lista no debe ser una parada de Tab: el foco
  // sigue a los botones del panel (lo verificó la demo con Chrome).
  expect(document.getElementById("empleado-resultados")).toHaveAttribute("tabindex", "-1");

  await usuario.keyboard("{Escape}");
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
  expect(entrada.getAttribute("aria-controls")).toBeNull();
});

it("M1.1 (revisión): Escape durante el debounce cancela la búsqueda pendiente", async () => {
  const buscar: BuscarEmpleadosFn = vi.fn(async () => resultado([ana]));
  render(<BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="faltas" buscar={buscar} />);
  const entrada = screen.getByLabelText("Empleado");

  fireEvent.change(entrada, { target: { value: "ana" } });
  fireEvent.keyDown(entrada, { key: "Escape" });

  await new Promise((resolve) => setTimeout(resolve, 350));
  expect(buscar).not.toHaveBeenCalled();
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
  expect(entrada).toHaveValue("ana");
});

it("M1.1: con un valor inicial muestra la selección actual sin buscar", async () => {
  const buscar: BuscarEmpleadosFn = vi.fn(async () => resultado([ana]));
  const { container } = render(
    <BuscadorEmpleado id="empleado" nombre="empleado" etiqueta="Empleado" proposito="vacaciones"
      buscar={buscar} valorInicial={ana} />,
  );

  expect(screen.getByText(/Seleccionado: Paz, Ana · Legajo 0042/)).toBeInTheDocument();
  expect(container.querySelector<HTMLInputElement>('input[name="empleado"]')?.value).toBe("9");
  expect(buscar).not.toHaveBeenCalled();
});
