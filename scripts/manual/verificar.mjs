import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const raiz = "src/app";
const manual = await readFile("docs/manual/README.md", "utf8");
async function paginas(dir) {
  const entradas = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entradas.map(async (entrada) => {
    const ruta = join(dir, entrada.name);
    if (entrada.isDirectory()) return paginas(ruta);
    return entrada.name === "page.tsx" ? [ruta] : [];
  }))).flat();
}
let faltan = 0;
for (const archivo of await paginas(raiz)) {
  const segmentos = relative(raiz, archivo).split(sep).filter((s) => s !== "page.tsx" && !/^\(.*\)$/.test(s));
  const ruta = "/" + segmentos.join("/");
  if (!manual.includes("`" + ruta + "`")) {
    console.error("Falta documentar:", ruta);
    faltan++;
  }
}
if (faltan) process.exitCode = 1;
else console.log("Todas las rutas page.tsx están mencionadas en el manual.");
