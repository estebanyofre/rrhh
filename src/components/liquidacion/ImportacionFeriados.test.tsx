import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import {
  ImportacionFeriados,
  type EstadoConfirmarImportacion,
  type EstadoPrevisualizarImportacion,
} from "./ImportacionFeriados";

/**
 * TK-103 · UC-102: importar feriados del año con previsualización. El año
 * actual y el siguiente se ofrecen; lo ya cargado va deshabilitado y lo nuevo
 * viene seleccionado por defecto; la fuente es comunitaria y se avisa.
 */

const previa = {
  anio: 2026,
  dias: [
    { fecha: "2026-01-01", nombre: "Año Nuevo", tipo: "FERIADO_NACIONAL" as const, yaExiste: false },
    { fecha: "2026-03-24", nombre: "Día de la Memoria", tipo: "FERIADO_NACIONAL" as const, yaExiste: true },
    { fecha: "2026-06-19", nombre: "Puente de junio", tipo: "DIA_NO_LABORABLE" as const, yaExiste: false },
  ],
  avisos: ["Se ignoró el día 2026-06-20 con tipo «otro»."],
};

type AccionPrevia = (
  estado: EstadoPrevisualizarImportacion,
  datos: FormData,
) => Promise<EstadoPrevisualizarImportacion>;
type AccionConfirmar = (
  estado: EstadoConfirmarImportacion,
  datos: FormData,
) => Promise<EstadoConfirmarImportacion>;

function preparar(accionPrevisualizar: AccionPrevia = async () => ({}),
  accionConfirmar: AccionConfirmar = async () => ({})) {
  const previaMock = vi.fn(accionPrevisualizar);
  const confirmarMock = vi.fn(accionConfirmar);
  render(
    <ImportacionFeriados
      anioActual={2026}
      accionPrevisualizar={previaMock}
      accionConfirmar={confirmarMock}
    />,
  );
  return { previaMock, confirmarMock };
}

it("TK-103 · UC-102: el selector ofrece el año actual y el siguiente, y aclara que la fuente es comunitaria", () => {
  preparar();
  const opciones = Array.from(
    (screen.getByLabelText("Año") as HTMLSelectElement).options,
  ).map((opcion) => opcion.value);
  expect(opciones).toEqual(["2026", "2027"]);
  expect(screen.getByText(/fuente es comunitaria \(argentinadatos\.com\)/)).toBeInTheDocument();
  expect(screen.getByText(/revisar los feriados trasladables y los puentes/)).toBeInTheDocument();
});

it("TK-103 · UC-102: la previsualización muestra fechas DD/MM/YYYY, avisos y lo ya cargado deshabilitado", async () => {
  const usuario = userEvent.setup();
  preparar(async () => ({ previsualizacion: previa }));

  await usuario.click(screen.getByRole("button", { name: "Buscar feriados" }));

  expect(await screen.findByRole("cell", { name: "01/01/2026" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "19/06/2026" })).toBeInTheDocument();
  expect(screen.getByText("Se ignoró el día 2026-06-20 con tipo «otro».")).toBeInTheDocument();
  expect(screen.getByText("Ya cargado")).toBeInTheDocument();
  expect(screen.getByLabelText("Importar Día de la Memoria del 24/03/2026")).toBeDisabled();
  await waitFor(() => {
    expect(screen.getByLabelText("Importar Año Nuevo del 01/01/2026")).toBeChecked();
  });
  expect(screen.getByLabelText("Importar Puente de junio del 19/06/2026")).toBeChecked();
});

it("TK-103 · UC-102: importar manda solo las fechas elegidas y muestra el resultado", async () => {
  const usuario = userEvent.setup();
  const { confirmarMock } = preparar(
    async () => ({ previsualizacion: previa }),
    async () => ({ resultado: { insertados: 1, yaExistentes: [], noEncontradas: [] } }),
  );

  await usuario.click(screen.getByRole("button", { name: "Buscar feriados" }));
  await screen.findByRole("cell", { name: "01/01/2026" });
  await usuario.click(screen.getByLabelText("Importar Año Nuevo del 01/01/2026"));
  await usuario.click(screen.getByRole("button", { name: "Importar seleccionados" }));

  const datos = confirmarMock.mock.calls[0]![1] as FormData;
  expect(datos.get("anio")).toBe("2026");
  expect(datos.getAll("fechas")).toEqual(["2026-06-19"]);
  expect(await screen.findByText(/Se importaron 1 días/)).toBeInTheDocument();
});

it("TK-103 · UC-102: si la fuente falla se muestra el mensaje para cargarlos manualmente", async () => {
  const usuario = userEvent.setup();
  preparar(async () => ({
    error: "No se pudo consultar la fuente de feriados; podés cargarlos manualmente.",
  }));

  await usuario.click(screen.getByRole("button", { name: "Buscar feriados" }));
  expect(await screen.findByText(
    "No se pudo consultar la fuente de feriados; podés cargarlos manualmente.",
  )).toBeInTheDocument();
});
