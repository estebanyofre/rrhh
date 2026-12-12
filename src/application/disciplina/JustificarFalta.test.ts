import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearJustificarFalta } from "./JustificarFalta";

const actor = unUsuario({ perfil: "EMPLEADO" });
const falta = idDe<"Falta">(1);
const certificado = new File(["%PDF-1.7"], "certificado.pdf", { type: "application/pdf" });

it("UC-18 · RN-FAL-08: no guarda una justificación para una falta ajena", async () => {
  const consultarParaJustificar = vi.fn().mockResolvedValue(null);
  const guardar = vi.fn();
  await expect(crearJustificarFalta({ consultarParaJustificar, guardar })(actor, falta, "Consulta médica", certificado))
    .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
  expect(consultarParaJustificar).toHaveBeenCalledExactlyOnceWith(actor, falta);
  expect(guardar).not.toHaveBeenCalled();
});

it("UC-18 (TK-47): RRHH guarda la justificación de una falta ajena habilitada por la consulta", async () => {
  const rrhh = unUsuario({ perfil: "RRHH" });
  const consultarParaJustificar = vi.fn().mockResolvedValue({ exigeCertificado: false, estado: "SIN_JUSTIFICAR" });
  const guardar = vi.fn();
  await crearJustificarFalta({ consultarParaJustificar, guardar })(rrhh, falta, "Justificación cargada por RRHH");
  expect(consultarParaJustificar).toHaveBeenCalledExactlyOnceWith(rrhh, falta);
  expect(guardar).toHaveBeenCalledExactlyOnceWith(rrhh, falta, "Justificación cargada por RRHH", undefined);
});

it("UC-18 (TK-47): un jefe de unidad sin el permiso es rechazado antes de consultar la falta", async () => {
  const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] });
  const consultarParaJustificar = vi.fn();
  const guardar = vi.fn();
  await expect(crearJustificarFalta({ consultarParaJustificar, guardar })(jefe, falta, "Motivo"))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(consultarParaJustificar).not.toHaveBeenCalled();
  expect(guardar).not.toHaveBeenCalled();
});

it("UC-18 · RN-FAL-05: exige texto y certificado cuando el tipo lo requiere", async () => {
  const consultarParaJustificar = vi.fn().mockResolvedValue({ exigeCertificado: true, estado: "SIN_JUSTIFICAR" });
  const guardar = vi.fn();
  const justificar = crearJustificarFalta({ consultarParaJustificar, guardar });
  await expect(justificar(actor, falta, "Consulta médica")).rejects.toMatchObject({ codigo: "FAL-JUSTIFICACION-INCOMPLETA" });
  await expect(justificar(actor, falta, "  ", certificado)).rejects.toMatchObject({ codigo: "FAL-JUSTIFICACION-INCOMPLETA" });
  expect(guardar).not.toHaveBeenCalled();
  await justificar(actor, falta, " Consulta médica ", certificado);
  expect(guardar).toHaveBeenCalledExactlyOnceWith(actor, falta, "Consulta médica", certificado);
});

it("UC-18 · RN-FAL-05: admite una justificación sin certificado si el tipo no lo exige", async () => {
  const consultarParaJustificar = vi.fn().mockResolvedValue({ exigeCertificado: false, estado: "RECHAZADA" });
  const guardar = vi.fn();
  await crearJustificarFalta({ consultarParaJustificar, guardar })(actor, falta, "Motivo particular");
  expect(guardar).toHaveBeenCalledExactlyOnceWith(actor, falta, "Motivo particular", undefined);
});
