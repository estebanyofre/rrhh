import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { guardarEmpleado } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), opcionesAltaEmpleado: vi.fn(), crearEmpleado: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

const datosAlta = {
  dni: "12345678", nombres: "Ana", apellido: "Paz", fechaIngreso: "2026-12-01",
  unidad: "2", categoria: "3", formaPago: "4", cuitCuil: "27123456789", cbu: "0123456789012345678901",
};

function formulario(datos: Record<string, string> = datosAlta): FormData {
  const form = new FormData();
  for (const [campo, valor] of Object.entries(datos)) form.set(campo, valor);
  return form;
}

it("UC-06: RRHH envía un legajo con la unidad y categoría iniciales; un empleado no puede enviarlo", async () => {
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  mocks.opcionesAltaEmpleado.mockResolvedValue({ empresaId: "1" });
  mocks.crearEmpleado.mockResolvedValue(7);
  const form = formulario();
  await expect(guardarEmpleado({}, form)).resolves.toEqual({ creado: true, creadoId: 7 });
  expect(mocks.crearEmpleado).toHaveBeenCalledWith(rrhh, {
    empresaId: 1, dni: "12345678", nombres: "Ana", apellido: "Paz", fechaIngreso: "2026-12-01",
    unidadId: 2, categoriaId: 3, formaPagoId: 4,
    cuitCuil: "27123456789", cbu: "0123456789012345678901",
  });
  expect(mocks.redirect).not.toHaveBeenCalled();
  mocks.crearEmpleado.mockClear();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  await expect(guardarEmpleado({}, form)).resolves.toHaveProperty("error");
  expect(mocks.crearEmpleado).not.toHaveBeenCalled();
});

it("UC-06 · UC-41: con continuarHorario el alta redirige al editor de horario del legajo creado", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.opcionesAltaEmpleado.mockResolvedValue({ empresaId: "1" });
  mocks.crearEmpleado.mockResolvedValue(9);
  const form = formulario();
  form.set("continuarHorario", "1");
  mocks.redirect.mockImplementation(() => { throw new Error("NEXT_REDIRECT"); });
  await expect(guardarEmpleado({}, form)).rejects.toThrow("NEXT_REDIRECT");
  expect(mocks.redirect).toHaveBeenCalledWith("/personal/empleados/9/horario");
  expect(mocks.crearEmpleado).toHaveBeenCalledTimes(1);
});
