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
  return writeXlsxFile(hojas, { fontFamily: "Arial" }).toBuffer();
}
