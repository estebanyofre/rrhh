import { expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { enviarJustificacion } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), justificarFalta: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, disciplina: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

it("UC-18: entrega texto y certificado, y comunica que un legajo ajeno no es accesible", async () => {
  const actor = unUsuario({ perfil: "EMPLEADO" });
  mocks.actual.mockResolvedValue(actor);
  const form = new FormData();
  const pdf = new File(["%PDF"], "certificado.pdf", { type: "application/pdf" });
  form.set("texto", "Motivo");
  form.set("certificado", pdf);
  await expect(enviarJustificacion("3", {}, form)).resolves.toEqual({ enviada: true });
  expect(mocks.justificarFalta).toHaveBeenCalledExactlyOnceWith(actor, 3, "Motivo", pdf);
  mocks.justificarFalta.mockRejectedValueOnce(new DomainError("AUT-FUERA-DE-ALCANCE"));
  await expect(enviarJustificacion("4", {}, form)).resolves.toHaveProperty("error");
});
