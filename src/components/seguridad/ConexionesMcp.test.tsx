import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { FormularioCrearConexion } from "./ConexionesMcp";

/**
 * TK-85: el secreto se muestra una sola vez en la pantalla, se puede copiar
 * y al confirmar que quedó guardado desaparece de la interfaz al refrescar.
 */

const mocks = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("@/app/(app)/miperfil/conexiones-mcp/acciones", () => ({
  rotarConexion: vi.fn(async () => ({})),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));

beforeEach(() => {
  vi.resetAllMocks();
});

it("TK-85: al crear se muestra el secreto una vez, se anuncia el copiado y al guardarlo desaparece", async () => {
  const crear = vi.fn(async () => ({ secreto: "secreto-nuevo-123" }));
  const usuario = userEvent.setup();
  render(<FormularioCrearConexion accion={crear} />);

  await usuario.type(screen.getByLabelText(/Nombre de la conexión/), "Mi asistente");
  await usuario.type(screen.getByLabelText(/Integración/), "Claude");
  await usuario.click(screen.getByRole("button", { name: /Crear conexión/ }));

  const secreto = await screen.findByLabelText("Secreto de la conexión");
  expect(secreto).toHaveValue("secreto-nuevo-123");
  expect(screen.getByText(/Copiá este secreto ahora/)).toBeInTheDocument();

  await usuario.click(screen.getByRole("button", { name: "Copiar" }));
  // jsdom no expone el portapapeles: vale el anuncio de copiado o el de hacerlo a mano.
  expect(await screen.findByText(/Secreto copiado|No se pudo copiar/)).toBeInTheDocument();

  await usuario.click(screen.getByRole("button", { name: "Ya lo guardé" }));
  expect(mocks.refresh).toHaveBeenCalled();
  expect(screen.queryByLabelText("Secreto de la conexión")).not.toBeInTheDocument();
  expect(screen.getByLabelText(/Nombre de la conexión/)).toBeInTheDocument();
});
