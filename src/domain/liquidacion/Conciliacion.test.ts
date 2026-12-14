import { describe, expect, it } from "vitest";
import {
  ENCABEZADO_EXPORTACION,
  ENCABEZADO_IMPORTACION,
  construirCsvExportacion,
  estadoConciliacion,
  parsearCsvConciliacion,
  parsearResultadosImportados,
} from "./Conciliacion";

const textoOk = [
  ENCABEZADO_IMPORTACION.join(";"),
  '30712345678;2026-03;A001;850000;120000;OK;123456789012;"Pago; parcial"',
  "30712345678;2026-03;A002;700000;;RECHAZADO;;Falta CBU",
].join("\r\n");

describe("TK-76 · RN-CON-02: el CSV de resultados se parsea y valida completo o no entra", () => {
  it("parsea separador ; con comillas y CRLF", () => {
    const filas = parsearCsvConciliacion(textoOk);
    expect(filas).toHaveLength(3);
    expect(filas[1]?.[7]).toBe("Pago; parcial");
  });

  it("mapea cada fila a un resultado tipado", () => {
    const resultados = parsearResultadosImportados(textoOk);
    expect(resultados).toEqual([
      {
        empresaCuit: "30712345678", periodo: "2026-03", legajo: "A001",
        netoOficialCentavos: 850000, aportesOficialCentavos: 120000,
        estado: "OK", constanciaNumero: "123456789012", observacion: "Pago; parcial",
      },
      {
        empresaCuit: "30712345678", periodo: "2026-03", legajo: "A002",
        netoOficialCentavos: 700000, aportesOficialCentavos: null,
        estado: "RECHAZADO", constanciaNumero: null, observacion: "Falta CBU",
      },
    ]);
  });

  it("rechaza encabezado distinto, importes inválidos y estados desconocidos", () => {
    expect(() => parsearResultadosImportados("legajo;neto\nA001;5"))
      .toThrow(expect.objectContaining({ codigo: "CON-ENCABEZADO-INVALIDO" }));
    expect(() => parsearResultadosImportados([
      ENCABEZADO_IMPORTACION.join(";"),
      "30712345678;2026-03;A001;no-numero;;OK;;",
    ].join("\n"))).toThrow(expect.objectContaining({ codigo: "CON-FILA-INVALIDA" }));
    expect(() => parsearResultadosImportados([
      ENCABEZADO_IMPORTACION.join(";"),
      "30712345678;2026-03;A001;100;;QUIZAS;;",
    ].join("\n"))).toThrow(expect.objectContaining({ codigo: "CON-FILA-INVALIDA" }));
  });

  it("rechaza un archivo sin filas de datos", () => {
    expect(() => parsearResultadosImportados(ENCABEZADO_IMPORTACION.join(";")))
      .toThrow(expect.objectContaining({ codigo: "CON-SIN-RESULTADOS" }));
  });
});

describe("TK-76 · RN-CON-01: la exportación v1 lleva empresa, período, legajo y centavos", () => {
  it("construye el CSV con encabezado fijo y escape de comillas", () => {
    const contenido = construirCsvExportacion({
      empresaCuit: "30712345678",
      periodo: "2026-03",
      lineas: [{
        legajo: "A001", empleado: 'Torres, Ana "Jefa"', categoria: "Administrativo",
        porcentajeRd: 5000, porcentajeMt: 5000,
        brutaCentavos: 1000000, faltasCentavos: 0, aportesCentavos: 170000,
        ajustesCentavos: 5000, netoRdCentavos: 835000, monotributoCentavos: 500000, netoCentavos: 1335000,
      }],
    });
    const filas = parsearCsvConciliacion(contenido);
    expect(filas[0]).toEqual([...ENCABEZADO_EXPORTACION]);
    expect(filas[1]).toEqual([
      "30712345678", "2026-03", "A001", 'Torres, Ana "Jefa"', "Administrativo",
      "5000", "5000", "1000000", "0", "170000", "5000", "835000", "500000", "1335000",
    ]);
  });
});

describe("TK-76 · RN-CON-03: la conciliación compara oficial contra sistema", () => {
  it("OK con neto igual concilia; con diferencia queda DIFERENCIA", () => {
    expect(estadoConciliacion("OK", 850000, 850000)).toBe("CONCILIADO");
    expect(estadoConciliacion("OK", 849900, 850000)).toBe("DIFERENCIA");
    expect(estadoConciliacion("DIFERENCIA", 850000, 850000)).toBe("DIFERENCIA");
    expect(estadoConciliacion("RECHAZADO", 850000, 850000)).toBe("RECHAZADO");
  });
});
