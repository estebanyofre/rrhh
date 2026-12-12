import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const raiz = "src/app";
const manual = await readFile("docs/manual/README.md", "utf8");
const cobertura = await readFile("docs/manual/cobertura.md", "utf8");
const referencia = await readFile("docs/manual/pantallas.md", "utf8");
const slug = (texto) => texto.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").replace(/ /g, "-");
const secciones = new Set([...referencia.matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1])));
async function paginas(dir) {
  const entradas = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entradas.map(async (entrada) => {
    const ruta = join(dir, entrada.name);
    if (entrada.isDirectory()) return paginas(ruta);
    return entrada.name === "page.tsx" ? [ruta] : [];
  }))).flat();
}
const rutas = new Set();
for (const archivo of await paginas(raiz)) {
  const segmentos = relative(raiz, archivo).split(sep).filter((s) => s !== "page.tsx" && !/^\(.*\)$/.test(s));
  rutas.add("/" + segmentos.join("/"));
}

const fichas = new Map();
let errores = 0;
for (const linea of cobertura.split(/\r?\n/)) {
  if (!linea.startsWith("| `/")) continue;
  const columnas = linea.split("|").slice(1, -1).map((c) => c.trim());
  const ruta = /^`(\/[^`]*)`$/.exec(columnas[0] ?? "")?.[1];
  const enlace = /^\[[^\]]+\]\(pantallas\.md#([^)]+)\)$/.exec(columnas[3] ?? "");
  if (columnas.length !== 4 || !ruta || !columnas[1] || !columnas[2] || !enlace) {
    console.error("Ficha incompleta:", linea);
    errores++;
    continue;
  }
  if (fichas.has(ruta)) {
    console.error("Ficha duplicada:", ruta);
    errores++;
  }
  if (!rutas.has(ruta)) {
    console.error("Ficha sin página:", ruta);
    errores++;
  }
  if (!secciones.has(decodeURIComponent(enlace[1]))) {
    console.error("Sección inexistente:", ruta, enlace[1]);
    errores++;
  }
  fichas.set(ruta, true);
}

for (const ruta of rutas) {
  if (!manual.includes("`" + ruta + "`")) {
    console.error("Falta ruta en el manual:", ruta);
    errores++;
  }
  if (!fichas.has(ruta)) {
    console.error("Falta ficha con entradas y acciones:", ruta);
    errores++;
  }
}
if (errores) process.exitCode = 1;
else console.log(`${rutas.size} pantallas: rutas, fichas de entradas y acciones, y referencias verificadas.`);
