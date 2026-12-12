import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { PlanillaVista } from "@/application/liquidacion/PlanillaVista";
import { unUsuario } from "@/testing/usuario";
import DetallePlanillaPage from "./page";

/**
 * TK-68: el borrador de la planilla identifica los feriados trabajados
 * confirmados como datos de revisión, solo con permiso de planilla y de
 * feriados. Sin liquidar, sin bloquear el envío y sin consultar en una
 * planilla que no está en borrador.
 */

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  consultarPlanillas: vi.fn(),
  formasPagoPlanilla: vi.fn(),
  consultarCalendario: vi.fn(),
  consultarConfirmacionesFeriado: vi.fn(),
}));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, liquidacion: mocks }) }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("No encontrado"); } }));
vi.mock("@/components/liquidacion/FormularioGenerarPlanilla", () => ({ FormularioGenerarPlanilla: () => null }));
vi.mock("@/components/liquidacion/FormularioEstadoPlanilla", () => ({ FormularioEstadoPlanilla: () => null }));
vi.mock("@/components/liquidacion/ConfirmacionPagoPlanilla", () => ({ ConfirmacionPagoPlanilla: () => null }));
vi.mock("@/components/liquidacion/VistaPlanilla", () => ({
  PasosPlanilla: () => null,
  periodoPlanilla: (planilla: PlanillaVista) => `${planilla.mes}/${planilla.anio}`,
  VistaPlanilla: () => null,
}));
vi.mock("../acciones", () => ({
  confirmarPago: vi.fn(),
  decidirPresentismoPlanilla: vi.fn(),
  editarLineaBorrador: vi.fn(),
  generarBorrador: vi.fn(),
  transicionarBorrador: vi.fn(),
}));

const planilla = (estado: PlanillaVista["estado"]): PlanillaVista => ({
  periodoId: 9,
  planillaId: 5,
  anio: 2026,
  mes: 12,
  estado,
  motivoDevolucion: null,
  pagadaEn: null,
  neto: 0,
  netoRd: 0,
  monotributo: 0,
  costo: 0,
  empleados: 1,
  bloqueadas: 0,
  advertencias: 0,
  presentismosPendientes: 0,
  lineas: [{
    id: 21, empleadoId: 7, nombre: "Pérez, Ana", legajo: "123", unidadId: 1, unidad: "Planta",
    categoria: "Operario", rd: 100, mt: 0, neto: 0, netoRd: 0, monotributo: 0,
    bruta: 0, faltas: 0, aportes: 0, contribuciones: 0, ajustes: 0, costo: 0,
    estado: "OK", alertas: [], presentismo: null, detalles: [],
  }],
});

const abrir = () => DetallePlanillaPage({
  params: Promise.resolve({ periodo: "9" }),
  searchParams: Promise.resolve({}),
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.formasPagoPlanilla.mockResolvedValue([]);
  mocks.consultarCalendario.mockResolvedValue([
    { id: 3, fecha: "2026-12-08", nombre: "Inmaculada Concepción", tipo: "FERIADO_NACIONAL" },
    { id: 4, fecha: "2026-12-24", nombre: "Nochebuena", tipo: "DIA_NO_LABORABLE" },
  ]);
  mocks.consultarConfirmacionesFeriado.mockImplementation(async (_actor: unknown, calendarioId: number) =>
    calendarioId === 3 ? [{
      confirmacionId: 11,
      empleadoId: 7,
      calendarioId: 3,
      fecha: "2026-12-08",
      tipo: "FERIADO_NACIONAL",
      nombre: "Inmaculada Concepción",
      tramos: [{ desde: 480, hasta: 720 }],
      minutosEfectivos: 240,
      estado: "CONFIRMADA_CON_TRABAJO",
      motivo: "Turno mañana confirmado",
      confirmadoPor: "usuario-rrhh",
      confirmadoEn: "2026-12-09T12:00:00Z",
    }] : []);
});

it("TK-68: en borrador y con ambos permisos consulta el calendario del período y muestra los feriados trabajados confirmados", async () => {
  mocks.actual.mockResolvedValue(unUsuario({
    permisos: ["planilla:leer", "planilla:generar", "feriados:administrar"],
  }));
  mocks.consultarPlanillas.mockResolvedValue([planilla("BORRADOR")]);

  render(await abrir());

  expect(mocks.consultarCalendario).toHaveBeenCalledWith(
    expect.anything(), "2026-12-01", "2026-12-31",
  );
  // Solo el feriado nacional: el día no laborable no se consulta como trabajado.
  expect(mocks.consultarConfirmacionesFeriado).toHaveBeenCalledTimes(1);
  expect(mocks.consultarConfirmacionesFeriado).toHaveBeenCalledWith(expect.anything(), 3);
  expect(screen.getByRole("heading", { name: "Feriados trabajados confirmados" })).toBeInTheDocument();
  expect(screen.getByRole("rowheader", { name: "Pérez, Ana" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "08/12/2026" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "240 min" })).toBeInTheDocument();
});

it("TK-68: con permiso de planilla pero sin feriados:administrar no consulta ni muestra el bloque", async () => {
  mocks.actual.mockResolvedValue(unUsuario({
    permisos: ["planilla:leer", "planilla:generar"],
  }));
  mocks.consultarPlanillas.mockResolvedValue([planilla("BORRADOR")]);

  render(await abrir());

  expect(mocks.consultarCalendario).not.toHaveBeenCalled();
  expect(mocks.consultarConfirmacionesFeriado).not.toHaveBeenCalled();
  expect(screen.queryByRole("heading", { name: "Feriados trabajados confirmados" })).toBeNull();
});

it("TK-68: en una planilla pagada no consulta ni muestra feriados trabajados", async () => {
  mocks.actual.mockResolvedValue(unUsuario({
    permisos: ["planilla:leer", "planilla:generar", "feriados:administrar"],
  }));
  mocks.consultarPlanillas.mockResolvedValue([planilla("PAGADA")]);

  render(await abrir());

  expect(mocks.consultarCalendario).not.toHaveBeenCalled();
  expect(mocks.consultarConfirmacionesFeriado).not.toHaveBeenCalled();
  expect(screen.queryByRole("heading", { name: "Feriados trabajados confirmados" })).toBeNull();
});
