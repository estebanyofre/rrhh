import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { resolverJustificacion } from "./revision";
import { eliminarFalta } from "./eliminar";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), revisarJustificacion: vi.fn(), borrarFalta: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, disciplina: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

it("UC-19 · RN-FAL-07: no guarda un rechazo sin motivo y sí permite aprobar", async () => {
  const actor = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(actor);
  const form = new FormData();
  form.set("decision", "rechazar");
  form.set("motivo", "   ");
  await expect(resolverJustificacion("3", {}, form)).resolves.toHaveProperty("error");
  expect(mocks.revisarJustificacion).not.toHaveBeenCalled();
  form.set("decision", "aprobar");
  await resolverJustificacion("3", {}, form);
  expect(mocks.revisarJustificacion).toHaveBeenCalledExactlyOnceWith(actor, 3, true, undefined);
  // TK-49: la confirmación viaja en la URL para verse tras el refresco, fuera del formulario reemplazado.
  expect(mocks.redirect).toHaveBeenCalledWith("/disciplina/faltas/3?revision=guardada");
});

it("RN-FAL-10: exige permiso y confirmación para borrar desde el detalle", async () => {
  const form = new FormData();
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  await expect(eliminarFalta("3", {}, form)).resolves.toHaveProperty("error");
  form.set("confirmar", "si");
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "EMPLEADO" }));
  await expect(eliminarFalta("3", {}, form)).resolves.toHaveProperty("error");
  expect(mocks.borrarFalta).not.toHaveBeenCalled();
  mocks.actual.mockResolvedValue(rrhh);
  await eliminarFalta("3", {}, form);
  expect(mocks.borrarFalta).toHaveBeenCalledExactlyOnceWith(rrhh, 3);
  expect(mocks.redirect).toHaveBeenCalledWith("/disciplina/faltas?borrada=1");
});
