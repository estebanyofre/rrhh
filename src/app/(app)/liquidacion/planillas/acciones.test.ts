import { expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { decidirPresentismoPlanilla, generarBorrador } from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  prepararPeriodo: vi.fn(),
  decidirPresentismo: vi.fn(),
  usarGenerarPlanilla: vi.fn(),
  registrar: vi.fn(async (_registro: { operacion: string; error: unknown; entrada?: unknown; actor?: unknown }) => undefined),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("@/lib/container", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/container")>();
  return {
    ...actual,
    crearContenedor: () => ({
      sesion: { actual: mocks.actual },
      liquidacion: {
        prepararPeriodo: mocks.prepararPeriodo,
        decidirPresentismo: mocks.decidirPresentismo,
        generarPlanilla: actual.conRegistro(
          { registrar: mocks.registrar },
          "liquidacion.generarPlanilla",
          mocks.usarGenerarPlanilla,
        ),
      },
    }),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

function formularioMes() {
  const form = new FormData();
  form.set("mes", "2027-03");
  return form;
}

it("LOG-02 · acción real: un DomainError mapeado sigue devolviendo el mensaje de formulario y queda registrado en warn", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.prepararPeriodo.mockResolvedValue(4);
  mocks.usarGenerarPlanilla.mockRejectedValue(new DomainError("LIQ-PERIODO-DUPLICADO"));
  mocks.registrar.mockClear();

  await expect(generarBorrador("", formularioMes())).resolves.toBe("Solo se puede recalcular un borrador.");

  expect(mocks.registrar).toHaveBeenCalledTimes(1);
  const registro = mocks.registrar.mock.calls[0]![0];
  expect(registro.operacion).toBe("liquidacion.generarPlanilla");
  expect(registro.error).toBeInstanceOf(DomainError);
  expect((registro.error as DomainError).codigo).toBe("LIQ-PERIODO-DUPLICADO");
  expect(registro.actor).toMatchObject({ perfil: "RRHH", alcance: "TODAS" });
  expect(registro.actor).not.toHaveProperty("email");
  expect(registro.entrada).toBe(4);
});

it("UC-46 · TK-67: pagar el premio íntegro llega al registro con su motivo", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.decidirPresentismo.mockResolvedValue(undefined);
  const form = new FormData();
  form.set("planillaId", "4");
  form.set("periodoId", "9");
  form.set("empleadoId", "7");
  form.set("accion", "PAGAR_INTEGRO");
  form.set("motivo", "Licencia aprobada");
  await expect(decidirPresentismoPlanilla({}, form)).resolves.toEqual({ decidida: true });
  expect(mocks.decidirPresentismo).toHaveBeenCalledWith(actor, expect.objectContaining({
    empleadoId: 7, accion: "PAGAR_INTEGRO", motivo: "Licencia aprobada",
  }));
});

it("LOG-01 · acción real: un error inesperado queda registrado con operación y entrada, y la acción lo relanza", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  const error = new Error("base caída");
  mocks.actual.mockResolvedValue(actor);
  mocks.prepararPeriodo.mockResolvedValue(4);
  mocks.usarGenerarPlanilla.mockRejectedValue(error);
  mocks.registrar.mockClear();

  await expect(generarBorrador("", formularioMes())).rejects.toBe(error);
  expect(mocks.registrar).toHaveBeenCalledTimes(1);
  const registro = mocks.registrar.mock.calls[0]![0];
  expect(registro.operacion).toBe("liquidacion.generarPlanilla");
  expect(registro.error).toBe(error);
  expect(registro.entrada).toBe(4);
});
