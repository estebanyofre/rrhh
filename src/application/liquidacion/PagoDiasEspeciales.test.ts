import { describe, expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  calcularPagoDiasEspeciales as calcularDominio,
} from "@/domain/liquidacion/PagoDiasEspeciales";
import {
  conceptosPagoDiasEspecialesEtapa,
  crearConfirmarImportacionFeriados,
  crearGuardarPorcentajeDiaEspecial,
  crearPrevisualizarImportacionFeriados,
  type FuenteFeriados,
  type RegistroImportacionFeriados,
} from "./PagoDiasEspeciales";

const empresaId = idDe<"Empresa">(1);
const rrhh = unUsuario({ perfil: "RRHH" });
const finanzas = unUsuario({ perfil: "FINANZAS" });

const porcentaje = {
  empresaId, caso: "FERIADO_TRABAJADO" as const, milesimas: 100000,
  vigenteDesde: "2026-12-01", motivo: "Validado por el contador",
};

/** TK-103 · RN-LIQ-51 (UC-101): porcentajes por empresa, caso y vigencia con conceptos:administrar. */
describe("TK-103 · UC-101 · RN-LIQ-51: configurar porcentajes de días especiales", () => {
  it("Finanzas genera un porcentaje validado, con el motivo recortado", async () => {
    const guardar = vi.fn();
    await expect(crearGuardarPorcentajeDiaEspecial({ guardar })(finanzas, {
      ...porcentaje, motivo: "  Validado por el contador  ",
    })).resolves.toBeUndefined();
    expect(guardar).toHaveBeenCalledExactlyOnceWith(finanzas, porcentaje);
  });

  it("un jefe sin conceptos:administrar no configura porcentajes (permiso antes que datos)", async () => {
    const guardar = vi.fn();
    await expect(crearGuardarPorcentajeDiaEspecial({ guardar })(
      unUsuario({ perfil: "JEFE_UNIDAD" }), porcentaje,
    )).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardar).not.toHaveBeenCalled();
  });

  it("un porcentaje fuera de rango se rechaza antes de persistir", async () => {
    const guardar = vi.fn();
    await expect(crearGuardarPorcentajeDiaEspecial({ guardar })(rrhh, {
      ...porcentaje, milesimas: 200001,
    })).rejects.toMatchObject({ codigo: "FER-PAGO-PORCENTAJE-INVALIDO" });
    expect(guardar).not.toHaveBeenCalled();
  });
});

const diasExternos: FuenteFeriados["obtener"] = async () => ({
  dias: [
    { fecha: "2027-01-01", nombre: "Año Nuevo", tipo: "FERIADO_NACIONAL" },
    { fecha: "2027-03-24", nombre: "Día de la Memoria", tipo: "FERIADO_NACIONAL" },
    { fecha: "2027-05-01", nombre: "Día del Trabajador", tipo: "FERIADO_NACIONAL" },
  ],
  avisos: ["Se ignoró un día con tipo «otro» el 2027-06-20."],
});

const registroImportacion = (existentes: readonly string[] = []): RegistroImportacionFeriados => ({
  async consultarCalendario() {
    return existentes.map((fecha, indice) => ({
      id: indice + 1, fecha, nombre: "Ya cargado",
      tipo: "FERIADO_NACIONAL" as const, pagaSiNoTrabaja: false,
    }));
  },
  async guardarDiasImportados() { return 0; },
});

/** TK-103 · UC-102: importar feriados del año con previsualización y confirmación. */
describe("TK-103 · UC-102: importar feriados del año", () => {
  it("previsualizar marca las fechas ya cargadas y conserva los avisos de la fuente", async () => {
    const fuente: FuenteFeriados = { obtener: diasExternos };
    const caso = crearPrevisualizarImportacionFeriados(fuente, registroImportacion(["2027-03-24"]));
    await expect(caso(rrhh, 2027)).resolves.toEqual({
      anio: 2027,
      dias: [
        { fecha: "2027-01-01", nombre: "Año Nuevo", tipo: "FERIADO_NACIONAL", yaExiste: false },
        { fecha: "2027-03-24", nombre: "Día de la Memoria", tipo: "FERIADO_NACIONAL", yaExiste: true },
        { fecha: "2027-05-01", nombre: "Día del Trabajador", tipo: "FERIADO_NACIONAL", yaExiste: false },
      ],
      avisos: ["Se ignoró un día con tipo «otro» el 2027-06-20."],
    });
  });

  it("sin feriados:administrar no previsualiza ni toca la fuente (permiso antes que datos)", async () => {
    const obtener = vi.fn(diasExternos);
    const caso = crearPrevisualizarImportacionFeriados({ obtener }, registroImportacion());
    await expect(caso(unUsuario({ perfil: "FINANZAS" }), 2027))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(obtener).not.toHaveBeenCalled();
  });

  it("un año inválido se rechaza antes de consultar la fuente", async () => {
    const obtener = vi.fn(diasExternos);
    const caso = crearPrevisualizarImportacionFeriados({ obtener }, registroImportacion());
    await expect(caso(rrhh, 1999)).rejects.toMatchObject({ codigo: "FER-IMPORTACION-ANIO-INVALIDO" });
    expect(obtener).not.toHaveBeenCalled();
  });

  it("si la fuente falla, el caso de uso responde FER-IMPORTACION-NO-DISPONIBLE", async () => {
    const fuente: FuenteFeriados = {
      async obtener() { throw new Error("red caída"); },
    };
    const caso = crearPrevisualizarImportacionFeriados(fuente, registroImportacion());
    await expect(caso(rrhh, 2027)).rejects.toMatchObject({ codigo: "FER-IMPORTACION-NO-DISPONIBLE" });
  });

  it("confirmar guarda solo las fechas seleccionadas que no existen, validadas contra la fuente", async () => {
    const guardados: unknown[] = [];
    const registro: RegistroImportacionFeriados = {
      async consultarCalendario() {
        return [{
          id: 9, fecha: "2027-03-24", nombre: "Ya cargado",
          tipo: "FERIADO_NACIONAL" as const, pagaSiNoTrabaja: false,
        }];
      },
      async guardarDiasImportados(actor, datos) {
        guardados.push(datos);
        return datos.length;
      },
    };
    const fuente: FuenteFeriados = { obtener: diasExternos };
    const caso = crearConfirmarImportacionFeriados(fuente, registro);
    const resultado = await caso(rrhh, 2027, ["2027-01-01", "2027-03-24", "2027-12-31"]);
    expect(resultado).toEqual({ insertados: 1, yaExistentes: ["2027-03-24"], noEncontradas: ["2027-12-31"] });
    expect(guardados).toEqual([[
      { fecha: "2027-01-01", nombre: "Año Nuevo", tipo: "FERIADO_NACIONAL", pagaSiNoTrabaja: false },
    ]]);
  });

  it("confirmar sin feriados:administrar no guarda nada", async () => {
    const guardarDiasImportados = vi.fn().mockResolvedValue(0);
    const registro: RegistroImportacionFeriados = {
      async consultarCalendario() { return []; },
      guardarDiasImportados,
    };
    const caso = crearConfirmarImportacionFeriados({ obtener: diasExternos }, registro);
    await expect(caso(unUsuario({ perfil: "FINANZAS" }), 2027, ["2027-01-01"]))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    expect(guardarDiasImportados).not.toHaveBeenCalled();
  });
});

/** TK-103 · RN-LIQ-55: el detalle congelado de planilla lleva caso, horas, valor hora, porcentaje e importe. */
describe("TK-103 · RN-LIQ-55: conceptos de etapa del pago de días especiales", () => {
  it("cada caso es un concepto fijo de etapa BRUTO con su ficha en la descripción", () => {
    const calculo = calcularDominio({
      modalidad: "HORARIA", precioCentavos: 500000, divisorHoras: null,
      fechaIngreso: "2026-01-01", fechaEgreso: null,
      desde: "2026-12-01", hasta: "2026-12-31", horarios: [],
      dias: [{
        fecha: "2026-12-25", tipo: "FERIADO_NACIONAL",
        confirmacion: [{ desde: 540, hasta: 1020 }],
      }],
      porcentajes: [
        { caso: "FERIADO_TRABAJADO", milesimas: 100000, vigenteDesde: "2020-01-01", vigenteHasta: null },
      ],
    });
    const conceptos = conceptosPagoDiasEspecialesEtapa(calculo);
    expect(conceptos).toHaveLength(1);
    expect(conceptos[0]).toMatchObject({
      codigo: "__FERIADO_TRABAJADO__",
      tipo: "BONIFICACION",
      etapa: "BRUTO",
      forma: "FIJO",
      montoCentavos: 4000000,
      desde: "2020-01-01",
      nombre: "Adicional por feriado trabajado (8 h al 100 % · valor hora $ 5.000,00)",
    });
    expect(conceptos.reduce((total, concepto) => total + concepto.montoCentavos, 0))
      .toBe(calculo.importeTotalCentavos);
  });

  it("un importe cero no genera ningún concepto", () => {
    const calculo = calcularDominio({
      modalidad: "HORARIA", precioCentavos: 500000, divisorHoras: null,
      fechaIngreso: "2026-01-01", fechaEgreso: null,
      desde: "2026-12-01", hasta: "2026-12-31", horarios: [],
      dias: [{
        fecha: "2026-12-24", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: false,
        confirmacion: [{ desde: 540, hasta: 780 }],
      }],
      porcentajes: [
        { caso: "NO_LABORABLE_TRABAJADO", milesimas: 0, vigenteDesde: "2020-01-01", vigenteHasta: null },
      ],
    });
    expect(conceptosPagoDiasEspecialesEtapa(calculo)).toEqual([]);
  });
});
