import { expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { anularSancion, guardarSancion } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), registrarSancion: vi.fn(), anularSancion: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, disciplina: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

it("UC-20: guarda la sanción y comunica el rechazo por alcance", async () => {
  const datos = new FormData();
  for (const [campo, valor] of Object.entries({ empleado: "1", nivel: "2", hecho: "2025-01-01", aplicacion: "2025-01-02", titulo: " Motivo " })) {
    datos.set(campo, valor);
  }
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  await expect(guardarSancion({}, datos)).resolves.toEqual({ guardada: true });
  expect(mocks.registrarSancion).toHaveBeenCalledExactlyOnceWith(rrhh, {
    empleado: 1, nivel: 2, hecho: "2025-01-01", aplicacion: "2025-01-02", titulo: "Motivo", descripcion: null,
  });
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] }));
  mocks.registrarSancion.mockRejectedValueOnce(new DomainError("AUT-FUERA-DE-ALCANCE"));
  await expect(guardarSancion({}, datos)).resolves.toHaveProperty("error");
});

it("UC-21: solo RRHH envía la anulación y exige un motivo no vacío", async () => {
  const form = new FormData();
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  form.set("motivo", "  ");
  await expect(anularSancion("3", {}, form)).resolves.toHaveProperty("error");
  form.set("motivo", " Rectificación ");
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "ADMIN" }));
  await expect(anularSancion("3", {}, form)).resolves.toHaveProperty("error");
  expect(mocks.anularSancion).not.toHaveBeenCalled();
  mocks.actual.mockResolvedValue(rrhh);
  await expect(anularSancion("3", {}, form)).resolves.toEqual({ anulada: true });
  expect(mocks.anularSancion).toHaveBeenCalledExactlyOnceWith(rrhh, 3, "Rectificación");
});
