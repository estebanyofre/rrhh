import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { guardarEmpleado } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), opcionesAltaEmpleado: vi.fn(), crearEmpleado: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, personal: mocks }) }));

it("UC-06: RRHH envía un legajo con la unidad y categoría iniciales; un empleado no puede enviarlo", async () => {
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  mocks.opcionesAltaEmpleado.mockResolvedValue({ empresaId: "1" });
  mocks.crearEmpleado.mockResolvedValue(7);
  const form = new FormData();
  for (const [campo, valor] of Object.entries({
    dni: "12345678", nombres: "Ana", apellido: "Paz", fechaIngreso: "2026-12-01",
    unidad: "2", categoria: "3", formaPago: "4", cuitCuil: "27123456789", cbu: "0123456789012345678901",
  })) form.set(campo, valor);
  await expect(guardarEmpleado({}, form)).resolves.toEqual({ creado: true });
  expect(mocks.crearEmpleado).toHaveBeenCalledWith(rrhh, {
    empresaId: 1, dni: "12345678", nombres: "Ana", apellido: "Paz", fechaIngreso: "2026-12-01",
    unidadId: 2, categoriaId: 3, formaPagoId: 4,
    cuitCuil: "27123456789", cbu: "0123456789012345678901",
  });
  mocks.crearEmpleado.mockClear();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  await expect(guardarEmpleado({}, form)).resolves.toHaveProperty("error");
  expect(mocks.crearEmpleado).not.toHaveBeenCalled();
});
