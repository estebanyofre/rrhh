import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearJustificarFalta } from "./JustificarFalta";

const actor = unUsuario({ perfil: "EMPLEADO" });
const falta = idDe<"Falta">(1);
const certificado = new File(["%PDF-1.7"], "certificado.pdf", { type: "application/pdf" });

it("UC-18 · RN-FAL-08: no guarda una justificación para una falta ajena", async () => {
  const consultarPropia = vi.fn().mockResolvedValue(null);
  const guardar = vi.fn();
  await expect(crearJustificarFalta({ consultarPropia, guardar })(actor, falta, "Consulta médica", certificado))
    .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
  expect(consultarPropia).toHaveBeenCalledExactlyOnceWith(actor.id, falta);
  expect(guardar).not.toHaveBeenCalled();
});

it("UC-18 · RN-FAL-05: exige texto y certificado cuando el tipo lo requiere", async () => {
  const consultarPropia = vi.fn().mockResolvedValue({ exigeCertificado: true, estado: "SIN_JUSTIFICAR" });
  const guardar = vi.fn();
  const justificar = crearJustificarFalta({ consultarPropia, guardar });
  await expect(justificar(actor, falta, "Consulta médica")).rejects.toMatchObject({ codigo: "FAL-JUSTIFICACION-INCOMPLETA" });
  await expect(justificar(actor, falta, "  ", certificado)).rejects.toMatchObject({ codigo: "FAL-JUSTIFICACION-INCOMPLETA" });
  expect(guardar).not.toHaveBeenCalled();
  await justificar(actor, falta, " Consulta médica ", certificado);
  expect(guardar).toHaveBeenCalledExactlyOnceWith(actor.id, falta, "Consulta médica", certificado);
});

it("UC-18 · RN-FAL-05: admite una justificación sin certificado si el tipo no lo exige", async () => {
  const consultarPropia = vi.fn().mockResolvedValue({ exigeCertificado: false, estado: "RECHAZADA" });
  const guardar = vi.fn();
  await crearJustificarFalta({ consultarPropia, guardar })(actor, falta, "Motivo particular");
  expect(guardar).toHaveBeenCalledExactlyOnceWith(actor.id, falta, "Motivo particular", undefined);
});
