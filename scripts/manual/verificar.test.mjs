import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const verificador = await readFile("scripts/manual/verificar.mjs", "utf8");
const fila = "| `/login` | Correo y contraseña | Entrar | [Acceso](pantallas.md#acceso) |";

async function verificar(t, { ficha = fila, pagina = true, seccion = "## Acceso" } = {}) {
  const directorio = await mkdtemp(join(tmpdir(), "rrhh-manual-"));
  t.after(() => rm(directorio, { recursive: true, force: true }));
  await mkdir(join(directorio, "scripts/manual"), { recursive: true });
  await mkdir(join(directorio, "src/app/login"), { recursive: true });
  await mkdir(join(directorio, "docs/manual"), { recursive: true });
  await writeFile(join(directorio, "scripts/manual/verificar.mjs"), verificador);
  if (pagina) await writeFile(join(directorio, "src/app/login/page.tsx"), "");
  await writeFile(join(directorio, "docs/manual/README.md"), "`/login`");
  await writeFile(join(directorio, "docs/manual/cobertura.md"), ficha);
  await writeFile(join(directorio, "docs/manual/pantallas.md"), seccion);
  return spawnSync(process.execPath, ["scripts/manual/verificar.mjs"], { cwd: directorio, encoding: "utf8" });
}

test("acepta una ficha completa por pantalla", async (t) => {
  const resultado = await verificar(t);
  assert.equal(resultado.status, 0, resultado.stderr);
  assert.match(resultado.stdout, /1 pantallas/);
});

test("rechaza una pantalla sin ficha", async (t) => {
  const resultado = await verificar(t, { ficha: "" });
  assert.equal(resultado.status, 1);
  assert.match(resultado.stderr, /Falta ficha/);
});

test("rechaza una ficha sin acciones", async (t) => {
  const resultado = await verificar(t, { ficha: "| `/login` | Correo | | [Acceso](pantallas.md#acceso) |" });
  assert.equal(resultado.status, 1);
  assert.match(resultado.stderr, /Ficha incompleta/);
});

test("rechaza una referencia inexistente", async (t) => {
  const resultado = await verificar(t, { seccion: "## Otra pantalla" });
  assert.equal(resultado.status, 1);
  assert.match(resultado.stderr, /Sección inexistente/);
});

test("rechaza fichas duplicadas o sin página", async (t) => {
  const duplicada = await verificar(t, { ficha: `${fila}\n${fila}` });
  const huerfana = await verificar(t, { pagina: false });
  assert.equal(duplicada.status, 1);
  assert.match(duplicada.stderr, /Ficha duplicada/);
  assert.equal(huerfana.status, 1);
  assert.match(huerfana.stderr, /Ficha sin página/);
});
