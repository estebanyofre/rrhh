import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearAsignarConcepto, crearCargarVigenciaConcepto, crearCrearConcepto,
} from "./GestionarConceptosM41";

const finanzas = unUsuario({ perfil: "FINANZAS" });
const alta = {
  empresaId: idDe<"Empresa">(1),
  codigo: "PREMIO",
  nombre: "Premio por producción",
  tipo: "BONIFICACION" as const,
  alcance: "EMPLEADO" as const,
  orden: 5,
  vigencia: {
    etapa: "BRUTO" as const, base: "BRUTO_SIN_FALTAS" as const,
    forma: "PORCENTAJE" as const, tasa: 10000, montoCentavos: null, vigenteDesde: "2027-01-01",
  },
};

it("UC-28 · RN-LIQ-33/34: Finanzas crea el concepto con su primera vigencia", async () => {
  const crear = vi.fn();
  const caso = crearCrearConcepto({ crear });
  await caso(finanzas, alta);
  expect(crear).toHaveBeenCalledExactlyOnceWith(finanzas, alta);
});

it("UC-28 · RN-AUT-03: sin conceptos:administrar no crea conceptos", async () => {
  const crear = vi.fn();
  const caso = crearCrearConcepto({ crear });
  await expect(caso(unUsuario({ perfil: "EMPLEADO" }), alta))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(crear).not.toHaveBeenCalled();
});

it("UC-28 · RN-LIQ-34: el error de validación de campo se propaga con su código", async () => {
  const crear = vi.fn();
  const caso = crearCrearConcepto({ crear });
  await expect(caso(finanzas, { ...alta, codigo: "  " }))
    .rejects.toMatchObject({ codigo: "LIQ-CONCEPTO-CODIGO-REQUERIDO" });
  expect(crear).not.toHaveBeenCalled();
});

it("UC-28 · RN-LIQ-33: asigna el concepto por empleado o por categoría", async () => {
  const asignar = vi.fn();
  const caso = crearAsignarConcepto({ asignar });
  await caso(finanzas, {
    conceptoId: idDe<"Concepto">(9), empleadoId: 7, categoriaId: null,
    vigenteDesde: "2027-01-01", vigenteHasta: null,
  });
  expect(asignar).toHaveBeenCalledExactlyOnceWith(finanzas, {
    conceptoId: idDe<"Concepto">(9), empleadoId: 7, categoriaId: null,
    vigenteDesde: "2027-01-01", vigenteHasta: null,
  });
  await expect(caso(finanzas, {
    conceptoId: idDe<"Concepto">(9), empleadoId: null, categoriaId: null,
    vigenteDesde: "2027-01-01", vigenteHasta: null,
  })).rejects.toMatchObject({ codigo: "LIQ-ASIGNACION-INVALIDA" });
  expect(asignar).toHaveBeenCalledTimes(1);
});

it("UC-28: carga una vigencia nueva de etapa para un concepto existente", async () => {
  const cargarVigencia = vi.fn();
  const caso = crearCargarVigenciaConcepto({ cargarVigencia });
  await caso(finanzas, idDe<"Concepto">(9), {
    etapa: "NETO", base: "BRUTO_CON_FALTAS", forma: "FIJO",
    tasa: null, montoCentavos: 25_000, vigenteDesde: "2027-02-01",
  });
  expect(cargarVigencia).toHaveBeenCalledExactlyOnceWith(finanzas, idDe<"Concepto">(9), {
    etapa: "NETO", base: "BRUTO_CON_FALTAS", forma: "FIJO",
    tasa: null, montoCentavos: 25_000, vigenteDesde: "2027-02-01",
  });
});
