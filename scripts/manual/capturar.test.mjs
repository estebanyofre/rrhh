import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const capturador = await readFile("scripts/manual/capturar.mjs", "utf8");
// Reemplazo de Playwright: no abre navegador ni toca la red; registra las rutas
// de las capturas en capturas.json para verificar el destino real usado.
const playwrightFalso = `
import { writeFileSync } from "node:fs";
const capturas = [];
export const chromium = {
  async launch() {
    return {
      async newContext() {
        const pagina = {
          async goto(href) {
            pagina.ruta = new URL(href).pathname;
            return { ok: () => true };
          },
          url: () => "http://localhost:3000" + (pagina.ruta ?? "/"),
          locator: () => ({ async innerText() { return ""; } }),
          async screenshot({ path }) { capturas.push(path); },
        };
        return { async newPage() { return pagina; }, async close() {} };
      },
      async close() {
        writeFileSync(new URL("./capturas.json", import.meta.url), JSON.stringify(capturas));
      },
    };
  },
};
`;
const paquete = JSON.stringify({ name: "playwright", version: "0.0.0", type: "module", main: "index.mjs" });

async function preparar(t) {
  const directorio = await mkdtemp(join(tmpdir(), "rrhh-captura-"));
  t.after(() => rm(directorio, { recursive: true, force: true }));
  await mkdir(join(directorio, "scripts/manual"), { recursive: true });
  await mkdir(join(directorio, "node_modules/playwright"), { recursive: true });
  await writeFile(join(directorio, "scripts/manual/capturar.mjs"), capturador);
  await writeFile(join(directorio, "node_modules/playwright/package.json"), paquete);
  await writeFile(join(directorio, "node_modules/playwright/index.mjs"), playwrightFalso);
  return directorio;
}

function ejecutar(directorio, destino) {
  const env = { ...process.env };
  delete env.MANUAL_DESTINO;
  delete env.MANUAL_BASE_URL;
  delete env.MANUAL_RUTAS;
  if (destino !== undefined) env.MANUAL_DESTINO = destino;
  return spawnSync(process.execPath, ["scripts/manual/capturar.mjs"], {
    cwd: directorio,
    encoding: "utf8",
    env,
  });
}

async function capturas(directorio) {
  const registro = join(directorio, "node_modules/playwright/capturas.json");
  const capturadas = JSON.parse(await readFile(registro, "utf8"));
  return capturadas.map((ruta) => relative(directorio, ruta).split(sep).join("/"));
}

test("captura en docs/manual/img cuando no se define MANUAL_DESTINO", async (t) => {
  const directorio = await preparar(t);
  const resultado = ejecutar(directorio);
  assert.equal(resultado.status, 0, resultado.stderr);
  assert.deepEqual(await capturas(directorio), [
    "docs/manual/img/acceso.png",
    "docs/manual/img/recuperar.png",
  ]);
});

test("con MANUAL_DESTINO captura aparte y deja intactas las imágenes existentes", async (t) => {
  const directorio = await preparar(t);
  const img = join(directorio, "docs/manual/img");
  await mkdir(img, { recursive: true });
  await writeFile(join(img, "acceso.png"), "original");
  const resultado = ejecutar(directorio, "capturas-prueba");
  assert.equal(resultado.status, 0, resultado.stderr);
  assert.deepEqual(await capturas(directorio), [
    "capturas-prueba/acceso.png",
    "capturas-prueba/recuperar.png",
  ]);
  assert.equal(await readFile(join(img, "acceso.png"), "utf8"), "original");
  assert.deepEqual(await readdir(img), ["acceso.png"]);
});

test("usa el destino por defecto si MANUAL_DESTINO está vacío", async (t) => {
  const directorio = await preparar(t);
  const resultado = ejecutar(directorio, "   ");
  assert.equal(resultado.status, 0, resultado.stderr);
  assert.deepEqual(await capturas(directorio), [
    "docs/manual/img/acceso.png",
    "docs/manual/img/recuperar.png",
  ]);
});

test("rechaza un destino absoluto", async (t) => {
  const directorio = await preparar(t);
  const resultado = ejecutar(directorio, join(tmpdir(), "rrhh-captura-afuera"));
  assert.equal(resultado.status, 1);
  assert.match(resultado.stderr, /MANUAL_DESTINO debe ser una ruta relativa dentro del proyecto\./);
  assert.equal(existsSync(join(directorio, "node_modules/playwright/capturas.json")), false);
});

test("rechaza un destino que sale del proyecto", async (t) => {
  const directorio = await preparar(t);
  const resultado = ejecutar(directorio, "../afuera");
  assert.equal(resultado.status, 1);
  assert.match(resultado.stderr, /MANUAL_DESTINO debe ser una ruta relativa dentro del proyecto\./);
  assert.equal(existsSync(join(directorio, "afuera")), false);
  assert.equal(existsSync(join(directorio, "node_modules/playwright/capturas.json")), false);
});
