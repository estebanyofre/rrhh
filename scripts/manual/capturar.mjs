import { mkdir, readFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { chromium } from "playwright";

// Solo se usa una instalación local de demostración ya iniciada. Nunca modifica
// registros ni ejecuta db:reset. Las credenciales se reciben por entorno.
const base = new URL(process.env.MANUAL_BASE_URL ?? "http://localhost:3000");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(base.hostname)) {
  throw new Error("La captura solo admite una aplicación local de demostración.");
}
// MANUAL_DESTINO permite probar en una carpeta alternativa sin sobrescribir
// las imágenes existentes; debe ser relativa y quedar dentro del proyecto.
function resolverDestino(valor = process.env.MANUAL_DESTINO) {
  const elegido = (valor ?? "").trim() || "docs/manual/img";
  const destino = resolve(elegido);
  const dentro = relative(process.cwd(), destino);
  if (isAbsolute(elegido) || dentro === ".." || dentro.startsWith(`..${sep}`) || isAbsolute(dentro)) {
    throw new Error("MANUAL_DESTINO debe ser una ruta relativa dentro del proyecto.");
  }
  return destino;
}
const destino = resolverDestino();
const rutas = [
  { ruta: "/login", archivo: "acceso.png" },
  { ruta: "/auth/recuperar", archivo: "recuperar.png" },
];
if (process.env.MANUAL_RUTAS) {
  const adicionales = JSON.parse(await readFile(process.env.MANUAL_RUTAS, "utf8"));
  if (!Array.isArray(adicionales)) throw new Error("MANUAL_RUTAS debe contener un arreglo JSON.");
  rutas.push(...adicionales);
}
await mkdir(destino, { recursive: true });
console.log(`Destino de las capturas: ${destino}`);
const navegador = await chromium.launch({ headless: true });
let fallos = 0;
try {
  for (const item of rutas) {
    if (!/^\/(?!\/)[^?#]*$/.test(item.ruta) || !/^[a-z0-9-]+\.png$/.test(item.archivo)) {
      throw new Error("Ruta o nombre de imagen inválido.");
    }
    const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const pagina = await contexto.newPage();
      if (item.usuarioEnv) {
        const correo = process.env[item.usuarioEnv];
        const clave = process.env[item.claveEnv];
        if (!correo || !clave) throw new Error("Faltan variables de credenciales para " + item.archivo);
        await pagina.goto(new URL("/login", base).href, { waitUntil: "networkidle" });
        await pagina.getByLabel("Correo").fill(correo);
        await pagina.getByLabel("Contraseña").fill(clave);
        await pagina.getByRole("button", { name: "Entrar" }).click();
        await pagina.waitForURL((url) => url.pathname !== "/login", { timeout: 15000 });
      }
      const respuesta = await pagina.goto(new URL(item.ruta, base).href, { waitUntil: "networkidle" });
      if (!respuesta?.ok() || new URL(pagina.url()).pathname !== item.ruta) {
        throw new Error("La ruta no respondió correctamente o redirigió: " + item.ruta);
      }
      const texto = await pagina.locator("body").innerText();
      if (/no ten[eé]s permiso|no tiene permiso|sin permiso/i.test(texto)) {
        throw new Error("La ruta mostró un mensaje de permiso: " + item.ruta);
      }
      await pagina.screenshot({ path: resolve(destino, item.archivo), fullPage: true });
      console.log(`Capturada ${item.ruta} → ${item.archivo}`);
    } catch (error) {
      fallos++;
      console.error(`No se pudo capturar ${item.ruta}: ${error.message}`);
    } finally {
      await contexto.close();
    }
  }
} finally {
  await navegador.close();
}
if (fallos) process.exitCode = 1;
