// Habilita el login del rol rrhh_app con la contraseña de .env.local (paso
// manual documentado en docs/03-der.md, sección 10, tras un `db reset`).
// No imprime credenciales.
import { readFileSync } from "node:fs";
import postgres from "postgres";

const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const leer = (clave) => {
  const linea = env.split("\n").find((l) => l.startsWith(`${clave}=`));
  if (!linea) throw new Error(`Falta ${clave} en .env.local`);
  return linea.slice(clave.length + 1).trim();
};

const dueno = new URL(leer("DATABASE_URL_OWNER"));
const app = new URL(leer("DATABASE_URL"));
const usuarioApp = app.username;
const claveApp = decodeURIComponent(app.password);

const sql = postgres(dueno.toString(), { max: 1 });
// ALTER ROLE no acepta parámetros ligados: se interpola con escape estricto.
const identificador = usuarioApp.replace(/"/g, '""');
const clave = claveApp.replace(/'/g, "''");
await sql.unsafe(`ALTER ROLE "${identificador}" WITH LOGIN PASSWORD '${clave}'`);
const rol = await sql`SELECT rolname, rolcanlogin FROM pg_roles WHERE rolname = ${usuarioApp}`;
console.log(`rol ${rol[0]?.rolname}: rolcanlogin=${rol[0]?.rolcanlogin}`);
await sql.end();
