import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { guardarEscala } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), consultarEscala: vi.fn(), guardarEscalaAntiguedad: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, vacaciones: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

it("UC-22: guarda una escala válida de la empresa y rechaza un envío sin permiso", async () => {
  const form = new FormData();
  form.set("escala", "0,4,14\n5,,21");
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  mocks.consultarEscala.mockResolvedValue({ empresa: 1, escala: [] });
  await expect(guardarEscala({}, form)).resolves.toMatchObject({ guardada: true });
  expect(mocks.guardarEscalaAntiguedad).toHaveBeenCalledExactlyOnceWith(actor, 1, [
    { aniosDesde: 0, aniosHasta: 4, dias: 14 },
    { aniosDesde: 5, aniosHasta: null, dias: 21 },
  ]);
  mocks.consultarEscala.mockClear();
  mocks.actual.mockResolvedValue(unUsuario({ permisos: [] }));
  await expect(guardarEscala({}, form)).resolves.toHaveProperty("error");
  expect(mocks.consultarEscala).not.toHaveBeenCalled();
});
