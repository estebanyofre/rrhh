import writeXlsxFile, { type Cell, type FileContent, type Sheet } from "write-excel-file/node";
import type { ExportacionPlanilla, PlanillaVista } from "@/application/liquidacion/PlanillaVista";

const moneda = '#,##0.00;(#,##0.00);"–"';
const columnasImportes = ["Remuneración bruta", "Descuento por faltas", "Aportes", "Contribuciones",
  "Ajustes", "Neto RD", "Monotributo", "Neto a pagar", "Costo laboral"];
const letrasDetalle = ["D", "E", "F", "G", "H", "I", "J", "K", "L"];
const letrasTotales = ["B", "C", "D", "E", "F", "G", "H", "I", "J"];

function cabecera(nombres: string[]): Cell[] {
  return nombres.map((value) => ({ value, fontWeight: "bold", backgroundColor: "#EDF3FA" }));
}

function importes(linea: PlanillaVista["lineas"][number]): Cell[] {
  return [linea.bruta, linea.faltas, linea.aportes, linea.contribuciones, linea.ajustes,
    linea.netoRd, linea.monotributo, linea.neto, linea.costo].map((value) => (
    value === null ? null : { value, type: Number, format: moneda }
  ));
}

function sumar(columna: string, ultima: number): Cell {
  return { type: "Formula", value: ultima < 2 ? "0" : `SUM(${columna}2:${columna}${ultima})`, format: moneda, fontWeight: "bold" };
}

export interface FilaHorasExtraExcel {
  readonly unidad: string;
  readonly legajo: string;
  readonly empleado: string;
  readonly descripcion: string;
  readonly importe: number;
}

/**
 * TK-103 · RN-LIQ-55: prefijos de los cuatro casos de pago de días especiales
 * tal como los congela la generación en la descripción del detalle (los
 * mismos nombres de `conceptosPagoDiasEspecialesEtapa`).
 */
const PREFIJOS_DIAS_ESPECIALES = [
  "Adicional por feriado trabajado",
  "Feriado nacional no trabajado",
  "Adicional por día no laborable trabajado",
  "Día no laborable pago no trabajado",
] as const;

function filasDeDetalle(
  planilla: PlanillaVista,
  esDeLaHoja: (descripcion: string) => boolean,
): FilaHorasExtraExcel[] {
  const filas: FilaHorasExtraExcel[] = [];
  for (const linea of planilla.lineas) {
    for (const detalle of linea.detalles) {
      if (detalle.etapa !== "BRUTO" || !esDeLaHoja(detalle.descripcion)) continue;
      filas.push({
        unidad: linea.unidad,
        legajo: linea.legajo,
        empleado: linea.nombre,
        descripcion: detalle.descripcion,
        importe: detalle.tipo === "DESCUENTO" ? -detalle.importe : detalle.importe,
      });
    }
  }
  return filas;
}

/**
 * TK-67 · RN-LIQ-26: filas de la hoja «Horas extra» del export, desde los
 * detalles congelados de cada línea (etapa BRUTO con horas extra en la
 * descripción, como las deja la generación). Los ajustes manuales con el
 * mismo texto no entran: su etapa es nula.
 */
export function filasHorasExtra(planilla: PlanillaVista): FilaHorasExtraExcel[] {
  return filasDeDetalle(planilla, (descripcion) => /horas extra/i.test(descripcion));
}

/**
 * TK-103 · UC-30 · RN-LIQ-55: filas de la hoja «Días especiales» del export,
 * desde los detalles congelados de cada línea (etapa BRUTO con los casos de
 * pago de días especiales en la descripción, como las deja la generación).
 * Los ajustes manuales con el mismo texto no entran: su etapa es nula.
 */
export function filasDiasEspeciales(planilla: PlanillaVista): FilaHorasExtraExcel[] {
  return filasDeDetalle(planilla, (descripcion) =>
    PREFIJOS_DIAS_ESPECIALES.some((prefijo) => descripcion.startsWith(prefijo)));
}

export function crearExcelPlanilla({ planilla, pagos }: ExportacionPlanilla) {
  const unidades = new Map<number, PlanillaVista["lineas"]>();
  for (const linea of planilla.lineas) {
    const anteriores = unidades.get(linea.unidadId);
    if (anteriores) anteriores.push(linea);
    else unidades.set(linea.unidadId, [linea]);
  }
  const hojas: Sheet<FileContent>[] = [];
  const resumen: Cell[][] = [cabecera(["Unidad de negocio", ...columnasImportes])];
  for (const [unidadId, lineas] of unidades) {
    const unidad = lineas[0]!.unidad;
    const prefijo = `${unidadId} `;
    const nombre = prefijo + unidad.replace(/[\[\]:*?/\\']/g, " ").trim().slice(0, 31 - prefijo.length);
    const ultima = lineas.length + 1;
    hojas.push({
      sheet: nombre, stickyRowsCount: 1,
      columns: [17, 30, 24, ...columnasImportes.map(() => 23)].map((width) => ({ width })),
      data: [
        cabecera(["Legajo", "Empleado", "Categoría", ...columnasImportes]),
        ...lineas.map((l) => [l.legajo, l.nombre, l.categoria, ...importes(l)]),
        ["Total de la unidad", null, null, ...letrasDetalle.map((letra) => sumar(letra, ultima))],
      ],
    });
    resumen.push([unidad, ...letrasDetalle.map((letra): Cell => ({
      type: "Formula", value: `'${nombre}'!${letra}${ultima + 1}`, format: moneda,
    }))]);
  }
  resumen.push(["Total de la planilla", ...letrasTotales.map((letra) => sumar(letra, resumen.length))]);
  hojas.unshift({
    sheet: "Totales", stickyRowsCount: 1, data: resumen,
    columns: [30, ...columnasImportes.map(() => 23)].map((width) => ({ width })),
  });
  if (pagos !== null) {
    const porLinea = new Map(pagos.map((pago) => [pago.lineaId, pago]));
    hojas.push({
      sheet: "Lista de pago", stickyRowsCount: 1,
      columns: [17, 30, 25, 28, 28, 22].map((width) => ({ width })),
      data: [
        cabecera(["Legajo", "Empleado", "Unidad de negocio", "CBU", "Alias", "Neto a pagar"]),
        ...planilla.lineas.map((l): Cell[] => {
          const pago = porLinea.get(l.id);
          return [l.legajo, l.nombre, l.unidad, pago?.cbu, pago?.alias,
            l.neto === null ? null : { value: l.neto, type: Number, format: moneda }];
        }),
        ["Total", null, null, null, null, sumar("F", planilla.lineas.length + 1)],
      ],
    });
  }
  // TK-67: hoja separada solo cuando hay filas; las hojas previas quedan
  // intactas (el export sin horas extra es el de siempre).
  const filasExtra = filasHorasExtra(planilla);
  if (filasExtra.length > 0) {
    hojas.push({
      sheet: "Horas extra", stickyRowsCount: 1,
      columns: [22, 12, 30, 58, 18].map((width) => ({ width })),
      data: [
        cabecera(["Unidad de negocio", "Legajo", "Empleado", "Concepto", "Importe"]),
        ...filasExtra.map((fila) => [
          fila.unidad, fila.legajo, fila.empleado, fila.descripcion,
          { value: fila.importe, type: Number, format: moneda } as Cell,
        ]),
        [null, null, null, "Total de horas extra", sumar("E", filasExtra.length + 1)],
      ],
    });
  }
  // TK-103: misma hoja separada para el pago de días especiales.
  const filasEspeciales = filasDiasEspeciales(planilla);
  if (filasEspeciales.length > 0) {
    hojas.push({
      sheet: "Días especiales", stickyRowsCount: 1,
      columns: [22, 12, 30, 58, 18].map((width) => ({ width })),
      data: [
        cabecera(["Unidad de negocio", "Legajo", "Empleado", "Concepto", "Importe"]),
        ...filasEspeciales.map((fila) => [
          fila.unidad, fila.legajo, fila.empleado, fila.descripcion,
          { value: fila.importe, type: Number, format: moneda } as Cell,
        ]),
        [null, null, null, "Total de días especiales", sumar("E", filasEspeciales.length + 1)],
      ],
    });
  }
  return writeXlsxFile(hojas, { fontFamily: "Arial" }).toBuffer();
}
