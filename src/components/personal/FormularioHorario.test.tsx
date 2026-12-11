import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { FormularioHorario, type EstadoHorario, type PrevisualizacionHorario } from "./FormularioHorario";

const accion = vi.fn(async (_estado: unknown, _datos: FormData) => ({}) as EstadoHorario);
const previsualizarBase = vi.fn(async () => ({ jornadas: [] }) as PrevisualizacionHorario);
const previsualizar: (definicion: string, desde: string, hasta: string) => Promise<PrevisualizacionHorario> = previsualizarBase;
const vacio = { semanasCiclo: 1, reglasSemanales: [], reglasMensuales: [], excepciones: [] };

const definicionDelFormulario = (): { semanasCiclo: number; reglasSemanales: unknown[]; excepciones: unknown[] } =>
  JSON.parse((document.querySelector("input[name='definicion']") as HTMLInputElement).value);

it("UC-41: arranca sin jornadas y agrega un tramo al primer día", async () => {
  const usuario = userEvent.setup();
  render(<FormularioHorario accion={accion} previsualizar={previsualizar} inicial={vacio} vigenteDesdeInicial="" motivoInicial="" />);
  expect(screen.getAllByText("Sin jornada").length).toBe(7);
  expect(definicionDelFormulario().reglasSemanales).toEqual([]);
  await usuario.click(screen.getAllByRole("button", { name: /Agregar tramo/ })[0]!);
  expect(definicionDelFormulario().reglasSemanales)
    .toEqual([{ diaSemana: 1, semanaCiclo: 1, tramos: [{ desde: 540, hasta: 1020 }] }]);
});

it("UC-41 · RN-HOR-04: el ciclo de dos semanas muestra su grilla y al reducirlo descarta las reglas fuera de rango", async () => {
  const usuario = userEvent.setup();
  render(<FormularioHorario accion={accion} previsualizar={previsualizar} inicial={{
    ...vacio,
    semanasCiclo: 2,
    reglasSemanales: [{ diaSemana: 1, semanaCiclo: 2, tramos: [{ desde: 840, hasta: 1320 }] }],
  }} vigenteDesdeInicial="" motivoInicial="" />);
  expect(screen.getByText("Semana 2 del ciclo")).toBeInTheDocument();
  expect(definicionDelFormulario().reglasSemanales).toHaveLength(1);
  await usuario.selectOptions(screen.getByLabelText("Semanas del ciclo"), "1");
  expect(definicionDelFormulario().semanasCiclo).toBe(1);
  expect(definicionDelFormulario().reglasSemanales).toEqual([]);
});

it("UC-41 · RN-HOR-08: una excepción sin jornada viaja sin tramos y con su fecha", async () => {
  const usuario = userEvent.setup();
  render(<FormularioHorario accion={accion} previsualizar={previsualizar} inicial={vacio} vigenteDesdeInicial="" motivoInicial="" />);
  await usuario.click(screen.getByRole("button", { name: "Agregar excepción" }));
  await usuario.type(screen.getByLabelText("Fecha (DD/MM/AAAA)"), "09/07/2026");
  expect(definicionDelFormulario().excepciones).toEqual([{ fecha: "2026-07-09", sinJornada: true, tramos: [] }]);
});

it("UC-41: la vista previa convierte el rango y muestra el error si el rango no es válido", async () => {
  const usuario = userEvent.setup();
  previsualizarBase.mockResolvedValueOnce({ error: "Ingresá el rango de la vista previa en formato DD/MM/AAAA." });
  render(<FormularioHorario accion={accion} previsualizar={previsualizar} inicial={vacio} vigenteDesdeInicial="" motivoInicial="" />);
  await usuario.type(screen.getByLabelText("Desde (DD/MM/AAAA)"), "05/01/2026");
  await usuario.click(screen.getByRole("button", { name: "Ver vista previa" }));
  expect(await screen.findByText("Ingresá el rango de la vista previa en formato DD/MM/AAAA.")).toBeInTheDocument();
  expect(previsualizar).toHaveBeenCalledWith(expect.any(String), "", "05/01/2026", "");
});
