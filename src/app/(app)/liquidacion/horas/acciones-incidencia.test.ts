import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { registrarIncidencia } from "./acciones-incidencia";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(), registrarIncidenciaPresentismo: vi.fn(), revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, liquidacion: mocks }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.registrarIncidenciaPresentismo.mockResolvedValue(undefined);
});

function formulario() {
  const form = new FormData();
  form.set("empleadoId", "7");
  form.set("fecha", "2027-01-05");
  form.set("tipo", "TARDANZA");
  form.set("minutos", "45");
  form.set("estado", "CONFIRMADA");
  form.set("motivo", "Tránsito");
  return form;
}

/** TK-67 · UC-45/46: registra la incidencia confirmada que prorratea por horas. */
it("TK-67: quien registra faltas guarda la incidencia del empleado elegido", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  await expect(registrarIncidencia({}, formulario())).resolves.toEqual({ guardada: true });
  expect(mocks.registrarIncidenciaPresentismo).toHaveBeenCalledWith(actor, {
    empleadoId: 7, fecha: "2027-01-05", tipo: "TARDANZA",
    minutos: 45, estado: "CONFIRMADA", motivo: "Tránsito",
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/liquidacion/horas");
});

it("TK-67 · RN-AUT-03: sin faltas:registrar no registra (Finanzas solo configura)", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "FINANZAS" }));
  await expect(registrarIncidencia({}, formulario()))
    .resolves.toMatchObject({ error: expect.stringContaining("permiso") });
  expect(mocks.registrarIncidenciaPresentismo).not.toHaveBeenCalled();
});

it("TK-67: los datos inválidos vuelven como errores por campo sin guardar", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  const form = formulario();
  form.set("minutos", "0");
  form.set("tipo", "AUSENCIA");
  await expect(registrarIncidencia({}, form)).resolves.toMatchObject({
    errores: { minutos: expect.any(String), tipo: expect.any(String) },
  });
  expect(mocks.registrarIncidenciaPresentismo).not.toHaveBeenCalled();
});
