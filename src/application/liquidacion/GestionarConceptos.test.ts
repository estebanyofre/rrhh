import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearCargarTasaConcepto } from "./GestionarConceptos";

const concepto = idDe<"Concepto">(4);

it("UC-28 · RN-AUT-03: exige el permiso conceptos:administrar antes de cargar una tasa", async () => {
  const cargar = vi.fn();
  await expect(crearCargarTasaConcepto({ cargar })(unUsuario({ permisos: [] }), concepto, 11, "2027-01-01"))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(cargar).not.toHaveBeenCalled();
});

it("UC-28 · RN-LIQ-04: rechaza una tasa fuera de rango sin llamar al registro", async () => {
  const cargar = vi.fn();
  await expect(crearCargarTasaConcepto({ cargar })(unUsuario({ perfil: "FINANZAS" }), concepto, 100001, "2027-01-01"))
    .rejects.toMatchObject({ codigo: "LIQ-TASA-VALOR-INVALIDO" });
  expect(cargar).not.toHaveBeenCalled();
});

it("UC-28: entrega el concepto, la tasa y la vigencia al registro", async () => {
  const cargar = vi.fn();
  const finanzas = unUsuario({ perfil: "FINANZAS" });
  await crearCargarTasaConcepto({ cargar })(finanzas, concepto, 10950, "2027-01-01");
  expect(cargar).toHaveBeenCalledExactlyOnceWith(finanzas, concepto, 10950, "2027-01-01");
});
