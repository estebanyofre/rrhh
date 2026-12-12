import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearConfigurarPresentismo, crearDecidirPresentismo, crearConsultarPresentismos,
  crearRegistrarIncidenciaPresentismo,
  type ConfiguracionPresentismoEntrada, type DecisionPresentismo,
} from "./GestionarPresentismo";

const finanzas = unUsuario({ perfil: "FINANZAS" });
const rrhh = unUsuario({ perfil: "RRHH" });

const vigente = (datos: Partial<ConfiguracionPresentismoEntrada> = {}): ConfiguracionPresentismoEntrada => ({
  categoriaId: 3, forma: "FIJO", base: "SALARIO_BASICO",
  tasa: null, montoCentavos: 100_000, vigenteDesde: "2027-01-01",
  efecto: "PRORRATEO", prorrateoPor: "HORAS", criterio: "CONFIRMADO",
  ...datos,
});

/** UC-45 · RN-LIQ-38: configura el presentismo por categoría y vigencia. */
describe("configurar presentismo (UC-45)", () => {
  it("Finanzas configura fijo con su ejemplo y quedan los datos validados", async () => {
    const configurar = vi.fn();
    const caso = crearConfigurarPresentismo({ configurar });
    await caso(finanzas, vigente());
    expect(configurar).toHaveBeenCalledExactlyOnceWith(finanzas, vigente());
  });

  it("TK-67: sin los campos nuevos se conserva el criterio anterior", async () => {
    const configurar = vi.fn();
    const caso = crearConfigurarPresentismo({ configurar });
    const legado = vigente({
      efecto: undefined, prorrateoPor: undefined, criterio: undefined,
    });
    await caso(finanzas, legado);
    expect(configurar).toHaveBeenCalledWith(finanzas, expect.objectContaining({
      efecto: "PERDIDA_TOTAL", prorrateoPor: "DIAS", criterio: "ANTERIOR",
    }));
  });

  it("UC-45 · RN-AUT-03: sin conceptos:administrar no configura", async () => {
    const configurar = vi.fn();
    const caso = crearConfigurarPresentismo({ configurar });
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), vigente()))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(configurar).not.toHaveBeenCalled();
  });

  it("UC-45: los errores de validación se propagan con su código", async () => {
    const configurar = vi.fn();
    const caso = crearConfigurarPresentismo({ configurar });
    await expect(caso(finanzas, vigente({ montoCentavos: 0 })))
      .rejects.toMatchObject({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" });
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

  it("TK-67: RRHH puede rechazar la reducción y pagar el premio íntegro", async () => {
    const decidir = vi.fn();
    const caso = crearDecidirPresentismo({ decidir });
    await caso(rrhh, {
      planillaId: idDe<"Planilla">(4), empleadoId: 7, accion: "PAGAR_INTEGRO", motivo: "  Licencia aprobada  ",
    });
    expect(decidir).toHaveBeenCalledExactlyOnceWith(rrhh, {
      planillaId: idDe<"Planilla">(4), empleadoId: 7, accion: "PAGAR_INTEGRO", motivo: "Licencia aprobada",
    });
  });

  it("UC-46 · RN-AUT-03: sin planilla:generar no decide", async () => {
    const decidir = vi.fn();
    const caso = crearDecidirPresentismo({ decidir });
    await expect(caso(unUsuario({ perfil: "FINANZAS" }), {
      planillaId: idDe<"Planilla">(4), empleadoId: 7, accion: "PAGAR_INTEGRO", motivo: null,
    })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(decidir).not.toHaveBeenCalled();
  });

  it("UC-46 · RN-LIQ-39: la acción es aplicar, pagar íntegro, descartar o revertir", async () => {
    const decidir = vi.fn();
    const caso = crearDecidirPresentismo({ decidir });
    await expect(caso(rrhh, {
      planillaId: idDe<"Planilla">(4), empleadoId: 7, accion: "SUMAR" as DecisionPresentismo, motivo: null,
    })).rejects.toMatchObject({ codigo: "LIQ-PRESENTISMO-ESTADO-INVALIDO" });
    expect(decidir).not.toHaveBeenCalled();
  });
});

/** TK-67: las tardanzas y salidas anticipadas confirmadas prorratean por horas. */
describe("registrar incidencia de presentismo (TK-67)", () => {
  const incidencia = {
    empleadoId: 7, fecha: "2027-01-05", tipo: "TARDANZA" as const,
    minutos: 45, estado: "CONFIRMADA" as const, motivo: "Tránsito",
  };

  it("quien registra faltas carga una incidencia confirmada con motivo", async () => {
    const registrar = vi.fn();
    const caso = crearRegistrarIncidenciaPresentismo({ registrar });
    await caso(rrhh, incidencia);
    expect(registrar).toHaveBeenCalledExactlyOnceWith(rrhh, incidencia);
  });

  it("RN-AUT-03: sin faltas:registrar no registra y Finanzas no amplía su acceso", async () => {
    const registrar = vi.fn();
    const caso = crearRegistrarIncidenciaPresentismo({ registrar });
    await expect(caso(finanzas, incidencia))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(registrar).not.toHaveBeenCalled();
  });

  it("rechaza minutos no positivos, tipo desconocido y fecha inválida", async () => {
    const registrar = vi.fn();
    const caso = crearRegistrarIncidenciaPresentismo({ registrar });
    await expect(caso(rrhh, { ...incidencia, minutos: 0 }))
      .rejects.toMatchObject({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" });
    await expect(caso(rrhh, { ...incidencia, tipo: "AUSENCIA" as typeof incidencia.tipo }))
      .rejects.toMatchObject({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" });
    await expect(caso(rrhh, { ...incidencia, fecha: "05/01/2027" }))
      .rejects.toMatchObject({ codigo: "LIQ-PRESENTISMO-VALOR-INVALIDO" });
    expect(registrar).not.toHaveBeenCalled();
  });
});
