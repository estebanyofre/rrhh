import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearConfigurarPresentismo, crearDecidirPresentismo, crearConsultarPresentismos,
  type DecisionPresentismo,
} from "./GestionarPresentismo";

const finanzas = unUsuario({ perfil: "FINANZAS" });
const rrhh = unUsuario({ perfil: "RRHH" });

/** UC-45 · RN-LIQ-38: configura el presentismo por categoría y vigencia. */
describe("configurar presentismo (UC-45)", () => {
  it("Finanzas configura fijo con su ejemplo y quedan los datos validados", async () => {
    const configurar = vi.fn();
    const caso = crearConfigurarPresentismo({ configurar });
    await caso(finanzas, {
      categoriaId: 3, forma: "FIJO", base: "SALARIO_BASICO",
      tasa: null, montoCentavos: 100_000, vigenteDesde: "2027-01-01",
    });
    expect(configurar).toHaveBeenCalledExactlyOnceWith(finanzas, {
      categoriaId: 3, forma: "FIJO", base: "SALARIO_BASICO",
      tasa: null, montoCentavos: 100_000, vigenteDesde: "2027-01-01",
    });
  });

  it("UC-45 · RN-AUT-03: sin conceptos:administrar no configura", async () => {
    const configurar = vi.fn();
    const caso = crearConfigurarPresentismo({ configurar });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), {
      categoriaId: 3, forma: "FIJO", base: "SALARIO_BASICO",
      tasa: null, montoCentavos: 100_000, vigenteDesde: "2027-01-01",
    })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(configurar).not.toHaveBeenCalled();
  });

  it("UC-45: los errores de validación se propagan con su código", async () => {
    const configurar = vi.fn();
    const caso = crearConfigurarPresentismo({ configurar });
    await expect(caso(finanzas, {
      categoriaId: 3, forma: "FIJO", base: "SALARIO_BASICO",
      tasa: null, montoCentavos: 0, vigenteDesde: "2027-01-01",
    })).rejects.toMatchObject({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" });
    expect(configurar).not.toHaveBeenCalled();
  });

  it("UC-45: lista las configuraciones con su historial", async () => {
    const configuraciones = [{ id: 1, categoriaNombre: "Producción", forma: "FIJO" }];
    const consultar = vi.fn().mockResolvedValue(configuraciones);
    const caso = crearConsultarPresentismos({ consultar });
    await expect(caso(finanzas)).resolves.toEqual(configuraciones);
  });
});

/** UC-46 · RN-LIQ-39: RRHH aplica o descarta en borrador, revertible. */
describe("decidir presentismo en borrador (UC-46)", () => {
  it("RRHH aplica la propuesta pendiente", async () => {
    const decidir = vi.fn();
    const caso = crearDecidirPresentismo({ decidir });
    await caso(rrhh, {
      planillaId: idDe<"Planilla">(4), empleadoId: 7, accion: "APLICAR", motivo: null,
    });
    expect(decidir).toHaveBeenCalledExactlyOnceWith(rrhh, {
      planillaId: idDe<"Planilla">(4), empleadoId: 7, accion: "APLICAR", motivo: null,
    });
  });

  it("UC-46 · RN-AUT-03: sin planilla:generar no decide", async () => {
    const decidir = vi.fn();
    const caso = crearDecidirPresentismo({ decidir });
    await expect(caso(unUsuario({ perfil: "FINANZAS" }), {
      planillaId: idDe<"Planilla">(4), empleadoId: 7, accion: "APLICAR", motivo: null,
    })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(decidir).not.toHaveBeenCalled();
  });

  it("UC-46 · RN-LIQ-39: la acción es aplicar, descartar o revertir", async () => {
    const decidir = vi.fn();
    const caso = crearDecidirPresentismo({ decidir });
    await expect(caso(rrhh, {
      planillaId: idDe<"Planilla">(4), empleadoId: 7, accion: "SUMAR" as DecisionPresentismo, motivo: null,
    })).rejects.toMatchObject({ codigo: "LIQ-PRESENTISMO-ESTADO-INVALIDO" });
    expect(decidir).not.toHaveBeenCalled();
  });
});
