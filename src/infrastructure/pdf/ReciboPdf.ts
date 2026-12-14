import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ReciboVista } from "@/application/liquidacion/ConsultarMisRecibos";

const moneda = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const importe = (valor: number | null) => valor === null ? "—" : moneda.format(valor);
const fecha = (iso: string) => iso.split("-").reverse().join("/");

/** T7.2 · UC-38: recibo de una línea pagada, con sus conceptos y totales. */
export async function crearReciboPdf(recibo: ReciboVista): Promise<Uint8Array> {
  const documento = await PDFDocument.create();
  const pagina: PDFPage = documento.addPage([595, 842]); // A4
  const normal = await documento.embedFont(StandardFonts.Helvetica);
  const negrita = await documento.embedFont(StandardFonts.HelveticaBold);
  const tinta = rgb(0.145, 0.165, 0.18);
  const tenue = rgb(0.36, 0.39, 0.41);
  let y = 790;
  const texto = (oracion: string, x: number, fuente: PDFFont, tamano: number, color = tinta) => {
    pagina.drawText(oracion, { x, y, size: tamano, font: fuente, color });
  };
  const fila = (concepto: string, valor: string, fuente: PDFFont = normal) => {
    texto(concepto, 50, fuente, 11);
    texto(valor, 545 - fuente.widthOfTextAtSize(valor, 11), fuente, 11);
    y -= 20;
  };

  texto("Recibo de haberes", 50, negrita, 20);
  y -= 34;
  texto(`Período: ${String(recibo.mes).padStart(2, "0")}/${recibo.anio}   Fecha de pago: ${fecha(recibo.pagadaEn)}`, 50, normal, 12, tenue);
  y -= 24;
  texto(`Empleado: ${recibo.empleado} (Legajo ${recibo.legajo})`, 50, normal, 12);
  if (recibo.categoria) {
    y -= 18;
    texto(`Categoría: ${recibo.categoria}`, 50, normal, 12);
  }
  // TK-74 · RN-REC-01 (art. 138): empleador, CUITs e ingreso, cuando constan.
  if (recibo.empleador) {
    y -= 18;
    texto(`Empleador: ${recibo.empleador}${recibo.empleadorCuit ? ` (CUIT ${recibo.empleadorCuit})` : ""}`, 50, normal, 12);
  }
  if (recibo.trabajadorCuit) {
    y -= 18;
    texto(`CUIT/CUIL del trabajador: ${recibo.trabajadorCuit}`, 50, normal, 12);
  }
  if (recibo.fechaIngreso) {
    y -= 18;
    texto(`Fecha de ingreso: ${fecha(recibo.fechaIngreso)}`, 50, normal, 12);
  }
  y -= 36;
  texto("Concepto", 50, negrita, 11);
  texto("Importe", 545 - negrita.widthOfTextAtSize("Importe", 11), negrita, 11);
  y -= 8;
  pagina.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1, color: tenue });
  y -= 22;

  for (const concepto of recibo.conceptos) {
    const firmado = concepto.tipo === "DESCUENTO" || concepto.tipo === "APORTE" ? -concepto.importe : concepto.importe;
    fila(concepto.descripcion, importe(firmado));
  }
  y -= 6;
  pagina.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1, color: tenue });
  y -= 24;
  fila("Remuneración bruta", importe(recibo.bruta));
  fila("Descuento por faltas", importe(recibo.faltas === null ? null : -recibo.faltas));
  fila("Aportes", importe(recibo.aportes === null ? null : -recibo.aportes));
  fila("Ajustes", importe(recibo.ajustes));
  fila("Neto en relación de dependencia", importe(recibo.netoRd), negrita);
  fila("Parte monotributista", importe(recibo.monotributo), negrita);
  y -= 8;
  fila("Neto a pagar", importe(recibo.neto), negrita);

  return documento.save();
}
