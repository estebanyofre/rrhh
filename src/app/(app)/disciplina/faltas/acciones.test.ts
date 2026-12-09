import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { DomainError } from "@/domain/shared/DomainError";
import { guardarFalta } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), registrarFalta: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, disciplina: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

it("UC-17: envía el formulario a registro y muestra el rechazo por alcance", async () => {
  const form = new FormData();
  for (const [campo, valor] of Object.entries({ empleado: "1", tipo: "2", desde: "2026-01-01", hasta: "2026-01-02" })) {
    form.set(campo, valor);
  }
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  await expect(guardarFalta({}, form)).resolves.toEqual({ guardada: true });
  expect(mocks.registrarFalta).toHaveBeenCalledWith(rrhh, {
    empleadoId: 1, tipoFaltaId: 2, desde: "2026-01-01", hasta: "2026-01-02",
  });
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] }));
  mocks.registrarFalta.mockRejectedValueOnce(new DomainError("AUT-FUERA-DE-ALCANCE"));
  await expect(guardarFalta({}, form)).resolves.toHaveProperty("error");
});
