import { inflateSync } from "node:zlib";
import { expect, it } from "vitest";
import type { ReciboVista } from "@/application/liquidacion/ConsultarMisRecibos";
import { crearReciboPdf } from "./ReciboPdf";

const recibo: ReciboVista = {
  id: 9, anio: 2026, mes: 12, pagadaEn: "2026-12-31", empleado: "Paz, Ana", legajo: "35",
  categoria: "Administrativa mensual", bruta: 1350, faltas: 0, aportes: 256.5, ajustes: 50,
  netoRd: 1143.5, monotributo: 0, neto: 1143.5,
  conceptos: [
    { id: 1, descripcion: "Jubilación", tipo: "APORTE", importe: 148.5, etapa: null, forma: null },
    { id: 2, descripcion: "Ajuste manual", tipo: "BONIFICACION", importe: 50, etapa: null, forma: null },
  ],
};

it("T7.2 · UC-38: genera un PDF válido con empleado, período y conceptos", async () => {
  const pdf = await crearReciboPdf(recibo);
  const crudo = new TextDecoder("latin1").decode(pdf);
  expect(crudo.startsWith("%PDF-")).toBe(true);
  expect(crudo.trimEnd().endsWith("%%EOF")).toBe(true);
  expect(pdf.length).toBeGreaterThan(1500);
  const buf = Buffer.from(pdf);
  const partes: string[] = [];
  let desde = 0;
  for (;;) {
    const inicio = buf.indexOf("stream", desde);
    if (inicio < 0) break;
    const datos = inicio + "stream".length + (buf[inicio + 6] === 13 ? 2 : 1);
    const fin = buf.indexOf("endstream", datos);
    if (fin < 0) break;
    try {
      partes.push(inflateSync(buf.subarray(datos, fin - 1)).toString("latin1"));
    } catch {
      // No todos los streams están comprimidos.
    }
    desde = fin + "endstream".length;
  }
  const contenido = partes.join("\n");
  const texto = [...contenido.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)]
    .map(([, hex]) => Buffer.from(hex ?? "", "hex").toString("latin1"))
    .join("\n");
  expect(texto).toContain("Paz, Ana");
  expect(texto).toContain("12/2026");
  expect(texto).toContain("Jubilación");
});
