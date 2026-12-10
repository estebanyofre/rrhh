import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FormularioCatalogo, type ResultadoEdicionCatalogo } from "./FormularioCatalogo";

type AccionMock = ReturnType<typeof vi.fn<(estado: ResultadoEdicionCatalogo, form: FormData) => Promise<ResultadoEdicionCatalogo>>>;

function renderCatalogo(accion: AccionMock) {
  render(
    <FormularioCatalogo
      tipo="falta"
      datos={{ id: "1", codigo: "ENFERMEDAD", nombre: "Enfermedad", activo: true, descuenta: false, certificado: false }}
      accion={accion}
    />,
  );
}

it("UC-16: Guardar envía el editor del catálogo, confirma y cierra", async () => {
  const accion = vi.fn<(estado: ResultadoEdicionCatalogo, form: FormData) => Promise<ResultadoEdicionCatalogo>>().mockResolvedValue({ error: null, guardada: true });
  renderCatalogo(accion);
  expect(screen.getByText(/Enfermedad · Activo/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Editar ENFERMEDAD" }));
  fireEvent.change(screen.getByLabelText(/Nombre/), { target: { value: "Enfermedad certificada" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

  await waitFor(() => expect(accion).toHaveBeenCalledOnce());
  expect(accion.mock.calls[0]?.[1].get("nombre")).toBe("Enfermedad certificada");
  expect(await screen.findByRole("status")).toHaveTextContent("Cambios guardados.");
  expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();
});

it("UC-16: Cancelar descarta los cambios del editor", async () => {
  const accion = vi.fn<(estado: ResultadoEdicionCatalogo, form: FormData) => Promise<ResultadoEdicionCatalogo>>().mockResolvedValue({ error: null, guardada: true });
  renderCatalogo(accion);

  fireEvent.click(screen.getByRole("button", { name: "Editar ENFERMEDAD" }));
  fireEvent.change(screen.getByLabelText(/Nombre/), { target: { value: "Borrador descartado" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(accion).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Editar ENFERMEDAD" }));
  expect(screen.getByLabelText(/Nombre/)).toHaveValue("Enfermedad");
});

it("UC-16: ante un error conserva los valores ingresados y mantiene el editor abierto", async () => {
  const accion = vi.fn<(estado: ResultadoEdicionCatalogo, form: FormData) => Promise<ResultadoEdicionCatalogo>>().mockResolvedValue({ error: "Revisá los datos ingresados.", guardada: false });
  renderCatalogo(accion);

  fireEvent.click(screen.getByRole("button", { name: "Editar ENFERMEDAD" }));
  const nombre = screen.getByLabelText(/Nombre/);
  fireEvent.change(nombre, { target: { value: "Enfermedad revisada" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Revisá los datos ingresados.");
  expect(nombre).toHaveValue("Enfermedad revisada");
  expect(screen.getByRole("button", { name: "Guardar" })).toBeInTheDocument();
});
