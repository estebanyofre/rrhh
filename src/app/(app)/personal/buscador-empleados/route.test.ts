import { expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), buscarEmpleadosParaSeleccion: vi.fn() }));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, personal: mocks }),
}));

const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] });

it("M1.1 · RN-AUT-03: sin sesión no busca ningún legajo", async () => {
  mocks.actual.mockResolvedValue(null);
  const respuesta = await GET(new Request("http://localhost/personal/buscador-empleados?proposito=faltas&q=ana"));
  expect(respuesta.status).toBe(403);
  expect(mocks.buscarEmpleadosParaSeleccion).not.toHaveBeenCalled();
});

it("M1.1: con sesión busca con el contexto del actor y responde JSON sin cachear", async () => {
  mocks.actual.mockResolvedValue(jefe);
  mocks.buscarEmpleadosParaSeleccion.mockResolvedValue({
    resultados: [{ id: "9", legajo: "0042", apellido: "Paz", nombres: "Ana" }],
    total: 1, pagina: 2, paginas: 1,
  });
  const respuesta = await GET(new Request("http://localhost/personal/buscador-empleados?proposito=faltas&q=ana&pagina=2"));
  expect(mocks.buscarEmpleadosParaSeleccion).toHaveBeenCalledWith(jefe, "faltas", "ana", 2);
  expect(respuesta.status).toBe(200);
  expect(respuesta.headers.get("cache-control")).toContain("no-store");
  await expect(respuesta.json()).resolves.toMatchObject({ total: 1, resultados: [{ legajo: "0042" }] });
});

it("M1.1 · RN-AUT-03: un propósito sin permiso responde 403 y nunca llega a los datos", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  mocks.buscarEmpleadosParaSeleccion.mockRejectedValue(new DomainError("AUT-SIN-PERMISO"));
  const respuesta = await GET(new Request("http://localhost/personal/buscador-empleados?proposito=faltas&q=ana"));
  expect(respuesta.status).toBe(403);
});

it("M1.1: un propósito o una página inválidos responden 400 sin buscar", async () => {
  mocks.actual.mockResolvedValue(jefe);
  mocks.buscarEmpleadosParaSeleccion.mockClear();
  for (const ruta of [
    "http://localhost/personal/buscador-empleados?proposito=otro&q=ana",
    "http://localhost/personal/buscador-empleados?proposito=faltas&q=ana&pagina=0",
    "http://localhost/personal/buscador-empleados?proposito=faltas&q=ana&pagina=abc",
    "http://localhost/personal/buscador-empleados?proposito=faltas&proposito=sanciones&q=ana",
  ]) {
    const respuesta = await GET(new Request(ruta));
    expect(respuesta.status, ruta).toBe(400);
  }
  expect(mocks.buscarEmpleadosParaSeleccion).not.toHaveBeenCalled();
});
