import { expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { guardarHorasAdicionales } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), cargarHorasAdicionales: vi.fn(), revalidatePath: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, liquidacion: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

const actor = unUsuario({ perfil: "RRHH" });

function formulario(datos: Record<string, string>): FormData {
  const form = new FormData();
  for (const [campo, valor] of Object.entries(datos)) form.set(campo, valor);
  return form;
}

const altaMinutos = {
  empleado: "7", fecha: "15/12/2026", modo: "MINUTOS", minutos: "120",
  desde: "", hasta: "", motivo: "Cobertura de ausencia",
};

it("UC-42: RRHH carga minutos, persiste en ISO y devuelve el legajo para el listado", async () => {
  mocks.actual.mockResolvedValue(actor);
  mocks.cargarHorasAdicionales.mockResolvedValue(undefined);
  await expect(guardarHorasAdicionales({}, formulario(altaMinutos)))
    .resolves.toEqual({ guardado: true, guardadoEmpleado: 7 });
  expect(mocks.cargarHorasAdicionales).toHaveBeenCalledWith(actor, {
    empleadoId: 7, fecha: "2026-12-15", modo: "MINUTOS", minutos: 120, tramo: null, motivo: "Cobertura de ausencia",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/liquidacion/horas-adicionales");
  expect(mocks.redirect).not.toHaveBeenCalled();
});

it("UC-42 · RN-HOR-11: un tramo que cruza medianoche viaja con sus minutos", async () => {
  mocks.actual.mockResolvedValue(actor);
  mocks.cargarHorasAdicionales.mockResolvedValue(undefined);
  await guardarHorasAdicionales({}, formulario({
    empleado: "7", fecha: "15/12/2026", modo: "TRAMO", minutos: "",
    desde: "21:00", hasta: "05:00", motivo: "Turno extra nocturno",
  }));
  expect(mocks.cargarHorasAdicionales).toHaveBeenCalledWith(actor, {
    empleadoId: 7, fecha: "2026-12-15", modo: "TRAMO", minutos: null,
    tramo: { desde: 1260, hasta: 300 }, motivo: "Turno extra nocturno",
  });
});

it("UC-42 · RN-HOR-11: rechaza minutos fuera de rango sin persistir", async () => {
  mocks.actual.mockResolvedValue(actor);
  const resultado = await guardarHorasAdicionales({}, formulario({ ...altaMinutos, minutos: "0" }));
  expect(resultado).toHaveProperty("error");
  expect(mocks.cargarHorasAdicionales).not.toHaveBeenCalled();
});

it("UC-42 · RN-AUT-03: sin horas:cargar no persiste", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  const resultado = await guardarHorasAdicionales({}, formulario(altaMinutos));
  expect(resultado).toHaveProperty("error");
  expect(mocks.cargarHorasAdicionales).not.toHaveBeenCalled();
});

it("UC-42: los errores de la base se traducen a mensajes concretos", async () => {
  mocks.actual.mockResolvedValue(actor);
  mocks.cargarHorasAdicionales.mockRejectedValue(new DomainError("HOR-HORA-DUPLICADA"));
  const resultado = await guardarHorasAdicionales({}, formulario(altaMinutos));
  expect(resultado).toMatchObject({ error: "Esa carga ya existe para el empleado en esa fecha (no se duplica por reintento)." });
});
