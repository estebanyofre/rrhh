import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearAutenticarPeticionMcp } from "@/infrastructure/mcp/autenticarPeticionMcp";
import { emitirClaveMcp } from "@/infrastructure/mcp/claveMcp";
import { DrizzleLectorConexionMcp } from "@/infrastructure/persistence/drizzle/DrizzleLectorConexionMcp";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";

it("RN-MCP-01/02: autentica con evidencia vigente y corta la misma credencial al revocarla", async () => {
  const { DATABASE_URL_TEST: ownerUrl, DATABASE_URL_TEST_RRHH: appUrl } = process.env;
  const local = (valor: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname);
  if (!ownerUrl || !appUrl || !local(ownerUrl) || !local(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const usuario = "00000000-0000-4000-8000-000000000102";
  const sesion = randomUUID();
  const clave = emitirClaveMcp();
  try {
    const [membresia] = await owner`
      select empresa_id from public.empresa_usuarios
      where usuario_id = ${usuario} and activo and estado = 'ACTIVA' order by empresa_id limit 1
    `;
    if (!membresia) throw new Error("Falta la membresía de prueba");
    await owner`insert into auth.sessions (id, user_id, aal) values (${sesion}, ${usuario}, 'aal1')`;
    const [conexion] = await owner`
      insert into private.conexiones_mcp (usuario_id, empresa_id, nombre, integracion, tipo, puede_conectar, huella_clave)
      values (${usuario}, ${membresia.empresa_id}, 'Prueba integración', 'prueba', 'CLAVE', true, ${clave.huella}) returning id
    `;
    if (!conexion) throw new Error("Falta la conexión de prueba");
    await owner`
      insert into private.conexion_mcp_permisos (conexion_id, permiso_id)
      select ${conexion.id}, id from public.permisos where codigo = 'personal:leer'
    `;

    await app.begin(async (tx) => {
      await tx`select set_config('app.usuario_id', ${usuario}, true)`;
      await tx`select set_config('app.empresa_id', ${String(membresia.empresa_id)}, true)`;
      const [resultado] = await tx`select private.registrar_evidencia_sesion_web_mcp(${conexion.id}, ${sesion}) as error`;
      expect(resultado?.error).toBeNull();
    });
    await owner`delete from auth.sessions where id = ${sesion}`;
    const db = drizzle(app);
    const lector = new DrizzleLectorConexionMcp(db);
    const contexto = new DrizzleLectorContextoUsuario(db);
    const autenticar = crearAutenticarPeticionMcp({
      verificar: async () => null,
      buscarClave: (huella) => lector.buscarClave(huella),
      buscarOAuth: (claims) => lector.buscarOAuth(claims),
      cargarIdentidad: (id, empresa) => contexto.cargar(id, empresa),
    });
    const bearer = `Bearer ${clave.secreto}`;
    expect(await autenticar(bearer, "LECTURA")).toMatchObject({
      conexionId: String(conexion.id),
      actor: { id: usuario, empresaId: Number(membresia.empresa_id), permisos: new Set(["personal:leer"]) },
    });
    await expect(autenticar(bearer, "ESCRITURA")).rejects.toMatchObject({ codigo: "MCP-ESCRITURA-NO-AUTORIZADA" });
    await owner`update private.conexiones_mcp set estado = 'REVOCADA', revocado_en = now() where id = ${conexion.id}`;
    expect(await autenticar(bearer, "LECTURA")).toBeNull();
  } finally {
    try {
      await owner`delete from private.conexiones_mcp where huella_clave = ${clave.huella}`;
      await owner`delete from auth.sessions where id = ${sesion}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
