import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import DetalleFaltaPage from "./page";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(), listarCertificados: vi.fn(), detalleRevisionFalta: vi.fn(), cruceDeFalta: vi.fn(),
  listarBloqueos: vi.fn(),
}));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, disciplina: mocks, conservacion: mocks }),
}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("No encontrado"); }, useRouter: () => ({ refresh: vi.fn() }) }));

const abrir = (searchParams: Record<string, string>) => DetalleFaltaPage({
  params: Promise.resolve({ id: "3" }), searchParams: Promise.resolve(searchParams),
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(unUsuario({ permisos: ["disciplina:leer", "faltas:revisar"] }));
  mocks.listarCertificados.mockResolvedValue({ estado: "JUSTIFICADA", archivos: [] });
  mocks.detalleRevisionFalta.mockResolvedValue({
    empleado: "Paz, Ana", tipo: "Enfermedad", desde: "2026-01-05", hasta: "2026-01-05",
    justificacion: "Consulta médica", motivo: null, estado: "JUSTIFICADA",
  });
  mocks.listarBloqueos.mockResolvedValue([]);
  mocks.cruceDeFalta.mockResolvedValue({
    diasDeTrabajo: [], diasSinJornada: [], minutosFaltados: 0, diasQueDescuentan: 0, minutosQueDescuentan: 0,
  });
});

it("TK-49: tras revisar, «Revisión guardada.» se ve fuera del formulario reemplazado", async () => {
  render(await abrir({ revision: "guardada" }));

  expect(screen.getByRole("status")).toHaveTextContent("Revisión guardada.");
  expect(screen.queryByRole("button", { name: "Aprobar justificación" })).not.toBeInTheDocument();
});

it("TK-49: sin el aviso en la URL no muestra la confirmación", async () => {
  render(await abrir({}));

  expect(screen.queryByText("Revisión guardada.")).not.toBeInTheDocument();
});
