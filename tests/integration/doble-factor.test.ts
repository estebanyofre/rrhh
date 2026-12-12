import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { drizzle } from "drizzle-orm/postgres-js";
import { generateSync } from "otplib";
import postgres from "postgres";
import { expect, it } from "vitest";
import {
  crearConfirmarActivacionDobleFactor,
  crearDesactivarDobleFactor,
  crearIniciarActivacionDobleFactor,
  crearRegenerarCodigosRespaldo,
  crearRestablecerDobleFactorEmpresa,
  crearRestablecerDobleFactorPlataforma,
  crearRevocarDatosAlCambiarClave,
  crearUsarCodigoRespaldo,
  crearVerificarCodigoAlIniciarSesion,
} from "@/application/identidad/DobleFactor";
import { crearListarUsuarios } from "@/application/identidad/ListarUsuarios";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { crearResolverSesion } from "@/application/shared/ResolverSesion";
import { empresaId as aEmpresaId, uuidDe, type UsuarioId } from "@/domain/shared/Ids";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { DrizzleLectorUsuarios } from "@/infrastructure/persistence/drizzle/DrizzleLectorUsuarios";
import { DrizzleRegistroDobleFactor } from "@/infrastructure/persistence/drizzle/DrizzleRegistroDobleFactor";
import { generarTokenDispositivo, sha256Hex } from "@/infrastructure/seguridad/dispositivo";
import { DobleFactorSupabase } from "@/infrastructure/supabase/DobleFactorSupabase";
import { AutenticacionSupabase } from "@/infrastructure/supabase/AutenticacionSupabase";
import { VerificadorSesionSupabase } from "@/infrastructure/supabase/VerificadorSesionSupabase";

const CLAVE = "ClaveDePrueba.2026!";
const RRHH_ID = "00000000-0000-4000-8000-000000000102";
const SUPER_ID = "00000000-0000-4000-8000-000000000100";

interface Entorno {
  url: string;
  clavePublica: string;
  claveAdmin: string;
  conexion: string;
  propietario: string;
}

function entorno(): Entorno {
  const {
    SUPABASE_TEST_URL: url, SUPABASE_TEST_KEY: clavePublica, SUPABASE_TEST_ADMIN_KEY: claveAdmin,
    DATABASE_URL_TEST_RRHH: conexion, DATABASE_URL_TEST: propietario,
  } = process.env;
  if (!url || !clavePublica || !claveAdmin || !conexion || !propietario || ![url, conexion, propietario].every(
    (valor) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname),
  )) {
    throw new Error("Se requiere Supabase local");
  }
  return { url, clavePublica, claveAdmin, conexion, propietario };
}

/**
 * TK-56 (ADR 0019): el ciclo completo del doble factor contra el Supabase
 * local, con los códigos generados por otplib desde el secreto del
 * enrolamiento, como haría una app autenticadora.
 */
async function conEntorno(probar: (p: {
  admin: SupabaseClient;
  owner: ReturnType<typeof postgres>;
  registro: DrizzleRegistroDobleFactor;
  lector: DrizzleLectorContextoUsuario;
  lectorUsuarios: DrizzleLectorUsuarios;
  empresaId: number;
  cliente: () => SupabaseClient;
  factorDe: (cliente: SupabaseClient) => DobleFactorSupabase;
  contextoDe: (cliente: SupabaseClient) => Promise<ContextoUsuario>;
  crearPersona: () => Promise<{ id: UsuarioId; email: string; clave: string }>;
  borrarPersona: (id: UsuarioId) => Promise<void>;
}) => Promise<void>) {
  const { url, clavePublica, claveAdmin, conexion, propietario } = entorno();
  const admin = createClient(url, claveAdmin, { auth: { persistSession: false, autoRefreshToken: false } });
  const sql = postgres(conexion, { max: 1, prepare: false });
  const owner = postgres(propietario, { max: 1 });
  const db = drizzle(sql);
  const lector = new DrizzleLectorContextoUsuario(db);
  const registro = new DrizzleRegistroDobleFactor(db);
  const [empresa] = await owner`select id from public.empresas where nombre = 'RRHH Demo S.A.' limit 1` as { id: number }[];
  if (!empresa) throw new Error("Falta la empresa de demostración del seed");
  const empresaId = empresa.id;

  const cliente = () => createClient(url, clavePublica, { auth: { persistSession: false, autoRefreshToken: false } });
  const factorDe = (c: SupabaseClient) => new DobleFactorSupabase(c.auth, admin.auth.admin);
  const contextoDe = async (c: SupabaseClient): Promise<ContextoUsuario> => {
    const factor = factorDe(c);
    const resolver = crearResolverSesion(
      new VerificadorSesionSupabase(c.auth),
      lector,
      async () => aEmpresaId(empresaId),
      async () => {
        const detalle = await factor.detalleSesion();
        return detalle ? { sessionId: detalle.sessionId, esAal2: detalle.esAal2 } : null;
      },
    );
    const contexto = await resolver();
    if (!contexto) throw new Error("La sesión de prueba no resolvió contexto");
    return contexto;
  };
  const crearPersona = async () => {
    const email = `${randomUUID()}@example.invalid`;
    const creada = await admin.auth.admin.createUser({ email, password: CLAVE, email_confirm: true });
    if (creada.error || !creada.data.user) throw new Error("No se pudo crear la persona de prueba en Auth");
    const id = uuidDe<"Usuario">(creada.data.user.id);
    await owner`
      insert into public.usuarios (id, email, nombres, apellido, activo)
      values (${id}, ${email}, 'Persona', 'Prueba', true)
      on conflict (id) do nothing`;
    await owner`
      insert into public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
      select ${empresaId}, ${id}, id, true, 'ACTIVA' from public.perfiles where codigo = 'EMPLEADO'`;
    return { id, email, clave: CLAVE };
  };
  const borrarPersona = async (id: UsuarioId) => {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) throw error;
  };

  try {
    await probar({
      admin, owner, registro, lector, lectorUsuarios: new DrizzleLectorUsuarios(db),
      empresaId, cliente, factorDe, contextoDe, crearPersona, borrarPersona,
    });
  } finally {
    await Promise.all([sql.end(), owner.end()]);
  }
}

const generadorDispositivos = { nuevo: () => generarTokenDispositivo() };

/** Códigos de respaldo de prueba con formato válido (no se imprimen). */
function generarCodigosDePrueba(): string[] {
  return Array.from({ length: 10 }, (_, i) => `PRUE${i}BA00${i}XYZ`.slice(0, 12));
}

type Probar = Parameters<Parameters<typeof conEntorno>[0]>[0];

/** Activa el doble factor de una persona recién creada y devuelve sus respaldos. */
async function activarPersona(p: Probar, persona: { email: string }): Promise<readonly string[]> {
  const cliente = p.cliente();
  expect((await cliente.auth.signInWithPassword({ email: persona.email, password: CLAVE })).error).toBeNull();
  const actor = await p.contextoDe(cliente);
  const factor = p.factorDe(cliente);
  const inscripcion = await crearIniciarActivacionDobleFactor(factor)(actor);
  const { codigosRespaldo } = await crearConfirmarActivacionDobleFactor(
    factor, p.registro, { generar: () => generarCodigosDePrueba() },
  )(actor, inscripcion.factorId, generateSync({ secret: inscripcion.secreto }));
  await cliente.auth.signOut();
  return codigosRespaldo;
}

async function contextoSemilla(p: Probar, id: string, empresaId: number | null): Promise<ContextoUsuario> {
  const cargado = await p.lector.cargar(uuidDe<"Usuario">(id), empresaId === null ? null : aEmpresaId(empresaId));
  if (!cargado) throw new Error("Falta el contexto semilla de prueba");
  return cargado.contexto;
}

it("TK-56 · UC-65/66/68/69/70 + RN-AUT-17/18/19/20/21/22: activar, verificar, recordar, regenerar, revocar y desactivar", async () => {
  await conEntorno(async (p) => {
    const persona = await p.crearPersona();
    try {
      // UC-65: el enrolamiento devuelve QR/secreto y el primer código activa.
      const cliente = p.cliente();
      expect((await cliente.auth.signInWithPassword({ email: persona.email, password: CLAVE })).error).toBeNull();
      const actor = await p.contextoDe(cliente);
      expect(actor.tieneDobleFactor).toBe(false); // RN-AUT-17: opcional, apagado por defecto
      const factor = p.factorDe(cliente);
      const inscripcion = await crearIniciarActivacionDobleFactor(factor)(actor);
      expect(inscripcion.codigoQr).toContain("data:image");
      expect(inscripcion.secreto.length).toBeGreaterThan(10);
      const codigoApp = generateSync({ secret: inscripcion.secreto });
      const { codigosRespaldo } = await crearConfirmarActivacionDobleFactor(
        factor, p.registro, { generar: () => generarCodigosDePrueba() },
      )(actor, inscripcion.factorId, codigoApp);
      expect(codigosRespaldo).toHaveLength(10);

      // RN-AUT-18: en la base solo quedan hashes, nunca el código en claro.
      const guardados = await p.owner`select hash from private.codigos_respaldo where usuario_id = ${persona.id}` as { hash: string }[];
      expect(guardados).toHaveLength(10);
      expect(guardados.map((f) => f.hash)).not.toContain(codigosRespaldo[0]!.replaceAll("-", ""));

      // UC-66: un ingreso nuevo queda pendiente (aal1) y un código malo se rechaza.
      const segundo = p.cliente();
      expect((await segundo.auth.signInWithPassword({ email: persona.email, password: CLAVE })).error).toBeNull();
      const factor2 = p.factorDe(segundo);
      const detalle = await factor2.detalleSesion();
      expect(detalle?.esAal2).toBe(false);
      const pendiente = await p.contextoDe(segundo);
      expect(pendiente).toMatchObject({ tieneDobleFactor: true, sesionVerificada: false }); // RN-AUT-22
      await expect(crearVerificarCodigoAlIniciarSesion(factor2, p.registro, generadorDispositivos)(
        pendiente, "000000", { recordar: false, nombreDispositivo: "Chrome · Linux" },
      )).rejects.toMatchObject({ codigo: "DFA-CODIGO-INVALIDO" });
      const { tokenDispositivo } = await crearVerificarCodigoAlIniciarSesion(factor2, p.registro, generadorDispositivos)(
        pendiente, generateSync({ secret: inscripcion.secreto }), { recordar: true, nombreDispositivo: "Chrome · Linux" },
      );
      expect(tokenDispositivo).toBeTruthy();
      expect((await factor2.detalleSesion())?.esAal2).toBe(true);

      // UC-69 + dispositivo recordado: el hash guardado valida y la próxima
      // sesión se registra sin código (el mismo camino que contextoServidor).
      const dispositivos = await p.registro.listarDispositivos(persona.id);
      expect(dispositivos).toHaveLength(1);
      expect(dispositivos[0]!.nombre).toBe("Chrome · Linux");
      expect(await p.registro.validarDispositivo(persona.id, sha256Hex(tokenDispositivo!))).toBe(true);

      const tercero = p.cliente();
      expect((await tercero.auth.signInWithPassword({ email: persona.email, password: CLAVE })).error).toBeNull();
      const detalleTercero = await p.factorDe(tercero).detalleSesion();
      expect(detalleTercero?.sessionId).toBeTruthy();
      await p.registro.registrarSesionVerificada(persona.id, detalleTercero!.sessionId!, "dispositivo");
      expect(await p.contextoDe(tercero)).toMatchObject({ sesionVerificada: true });

      // RN-AUT-19: vencido o revocado, el dispositivo vuelve a pedir el código.
      await p.owner`update private.dispositivos_confiables set expira_en = statement_timestamp() - interval '1 day' where usuario_id = ${persona.id}`;
      expect(await p.registro.validarDispositivo(persona.id, sha256Hex(tokenDispositivo!))).toBe(false);
      await p.owner`update private.dispositivos_confiables set expira_en = statement_timestamp() + interval '30 days' where usuario_id = ${persona.id}`;
      await p.registro.revocarDispositivo(persona.id, dispositivos[0]!.id);
      expect(await p.registro.validarDispositivo(persona.id, sha256Hex(tokenDispositivo!))).toBe(false);

      // UC-68: regenerar reemplaza los códigos; el viejo ya no sirve (UC-67).
      const verificado = await p.contextoDe(segundo);
      const { codigosRespaldo: nuevos } = await crearRegenerarCodigosRespaldo(
        p.registro, { generar: () => generarCodigosDePrueba().map((c) => `NUEV${c.slice(4)}`) },
      )(verificado);
      expect(nuevos).toHaveLength(10);
      const cuarto = p.cliente();
      expect((await cuarto.auth.signInWithPassword({ email: persona.email, password: CLAVE })).error).toBeNull();
      const actorCuarto = await p.contextoDe(cuarto);
      await expect(crearUsarCodigoRespaldo(p.factorDe(cuarto), p.registro, generadorDispositivos)(
        actorCuarto, codigosRespaldo[1]!, { recordar: false, nombreDispositivo: "Chrome" },
      )).rejects.toMatchObject({ codigo: "DFA-CODIGO-INVALIDO" });
      await expect(crearUsarCodigoRespaldo(p.factorDe(cuarto), p.registro, generadorDispositivos)(
        actorCuarto, nuevos[1]!, { recordar: false, nombreDispositivo: "Chrome" },
      )).resolves.toEqual({});
      // RN-AUT-18: el mismo código de respaldo no sirve dos veces.
      const quinto = p.cliente();
      expect((await quinto.auth.signInWithPassword({ email: persona.email, password: CLAVE })).error).toBeNull();
      await expect(crearUsarCodigoRespaldo(p.factorDe(quinto), p.registro, generadorDispositivos)(
        await p.contextoDe(quinto), nuevos[1]!, { recordar: false, nombreDispositivo: "Chrome" },
      )).rejects.toMatchObject({ codigo: "DFA-CODIGO-INVALIDO" });

      // RN-AUT-22: la sesión pendiente no ejecuta casos de uso protegidos.
      const sexto = p.cliente();
      expect((await sexto.auth.signInWithPassword({ email: persona.email, password: CLAVE })).error).toBeNull();
      const pendienteFinal = await p.contextoDe(sexto);
      await expect(crearListarUsuarios(p.lectorUsuarios)(pendienteFinal))
        .rejects.toMatchObject({ codigo: "AUT-SESION-PENDIENTE" });

      // UC-70 + RN-AUT-20/21: desactivar exige verificada y revoca todo.
      await expect(crearDesactivarDobleFactor(p.factorDe(sexto), p.registro)(pendienteFinal))
        .rejects.toMatchObject({ codigo: "AUT-SESION-PENDIENTE" });
      const verificado2 = await p.contextoDe(segundo);
      await crearDesactivarDobleFactor(p.factorDe(segundo), p.registro)(verificado2);
      const factores = await p.admin.auth.admin.mfa.listFactors({ userId: persona.id });
      expect(factores.error).toBeNull();
      expect(factores.data?.factors).toHaveLength(0);
      const respaldos = await p.owner`select count(*)::int as n from private.codigos_respaldo where usuario_id = ${persona.id}` as { n: number }[];
      expect(respaldos[0]!.n).toBe(0);
      const sesiones = await p.owner`select count(*)::int as n from private.sesiones_2fa where usuario_id = ${persona.id}` as { n: number }[];
      expect(sesiones[0]!.n).toBe(0);
    } finally {
      await p.borrarPersona(persona.id);
    }
  });
}, 60_000);

it("TK-56 · UC-71/72 + RN-AUT-21: restablecen el administrador de la empresa y el super admin; otra empresa, no", async () => {
  await conEntorno(async (p) => {
    const persona = await p.crearPersona();
    const otra = await p.crearPersona();
    try {
      await activarPersona(p, persona);
      await activarPersona(p, otra);

      // UC-71: RRHH de la empresa de la persona lo restablece y queda auditado.
      const rrhh = await contextoSemilla(p, RRHH_ID, p.empresaId);
      const clienteRrhh = p.cliente();
      await crearRestablecerDobleFactorEmpresa(p.factorDe(clienteRrhh), p.registro)(rrhh, persona.id);
      const factores = await p.admin.auth.admin.mfa.listFactors({ userId: persona.id });
      expect(factores.data?.factors).toHaveLength(0);
      const auditoria = await p.owner`
        select count(*)::int as n from public.auditoria_eventos
        where accion = 'DOBLE_FACTOR_RESTABLECIDO' and datos_nuevos ->> 'usuario_id' = ${persona.id}` as { n: number }[];
      expect(auditoria[0]!.n).toBeGreaterThanOrEqual(1);

      // UC-71: un objetivo que no es miembro se rechaza sin borrar factores.
      await expect(crearRestablecerDobleFactorEmpresa(p.factorDe(clienteRrhh), p.registro)(rrhh, uuidDe<"Usuario">(randomUUID())))
        .rejects.toMatchObject({ codigo: "USR-NO-MIEMBRO" });

      // UC-72: el super admin restablece a cualquier usuario con membresía.
      const superAdmin = await contextoSemilla(p, SUPER_ID, null);
      await crearRestablecerDobleFactorPlataforma(p.factorDe(clienteRrhh), p.registro)(superAdmin, otra.id);
      const factoresOtra = await p.admin.auth.admin.mfa.listFactors({ userId: otra.id });
      expect(factoresOtra.data?.factors).toHaveLength(0);

      // UC-72 · RN-AUT-11: nunca sobre otra cuenta de super admin.
      await expect(crearRestablecerDobleFactorPlataforma(p.factorDe(clienteRrhh), p.registro)(
        superAdmin, uuidDe<"Usuario">(SUPER_ID),
      )).rejects.toMatchObject({ codigo: "USR-NO-MIEMBRO" });
    } finally {
      await p.borrarPersona(persona.id);
      await p.borrarPersona(otra.id);
    }
  });
}, 60_000);

it("TK-56 · RN-AUT-21: cambiar la contraseña por recuperación revoca dispositivos, sesiones y respaldos", async () => {
  await conEntorno(async (p) => {
    const persona = await p.crearPersona();
    try {
      const codigos = await activarPersona(p, persona);

      // Un dispositivo recordado y una sesión verificada por respaldo.
      const cliente = p.cliente();
      expect((await cliente.auth.signInWithPassword({ email: persona.email, password: CLAVE })).error).toBeNull();
      const pendiente = await p.contextoDe(cliente);
      const { tokenDispositivo } = await crearUsarCodigoRespaldo(p.factorDe(cliente), p.registro, generadorDispositivos)(
        pendiente, codigos[0]!, { recordar: true, nombreDispositivo: "Chrome · Linux" },
      );
      expect(tokenDispositivo).toBeTruthy();
      expect(await p.registro.validarDispositivo(persona.id, sha256Hex(tokenDispositivo!))).toBe(true);

      // El enlace de recuperación cambia la clave (como UC-59/UC-60) y la
      // pantalla de aceptación revoca lo recordado (RN-AUT-21).
      const enlace = await p.admin.auth.admin.generateLink({ type: "recovery", email: persona.email });
      const token = enlace.data?.properties?.hashed_token;
      if (!token) throw new Error("El enlace de recuperación de prueba no trajo token");
      const porEnlace = p.cliente();
      expect((await porEnlace.auth.verifyOtp({ token_hash: token, type: "recovery" })).error).toBeNull();
      // Con el factor activo, updateUser de la sesión del enlace no alcanza
      // el nivel exigido (insufficient_aal): el adaptador cambia la clave
      // por la API de administración sobre la identidad ya verificada.
      const autenticacion = new AutenticacionSupabase(porEnlace.auth, "", p.admin.auth.admin);
      expect(await autenticacion.actualizarPasswordRecuperada("OtraClaveDePrueba.2026!")).toBe(true);
      await crearRevocarDatosAlCambiarClave(p.registro)(persona.id);

      expect(await p.registro.validarDispositivo(persona.id, sha256Hex(tokenDispositivo!))).toBe(false);
      // RN-AUT-21: la recuperación revoca dispositivos y sesiones, y los
      // códigos de respaldo (9 sin usar) siguen sirviendo del otro lado.
      const respaldos = await p.owner`select count(*)::int as n from private.codigos_respaldo where usuario_id = ${persona.id} and usado_en is null` as { n: number }[];
      expect(respaldos[0]!.n).toBe(9);
      const sesiones = await p.owner`select count(*)::int as n from private.sesiones_2fa where usuario_id = ${persona.id}` as { n: number }[];
      expect(sesiones[0]!.n).toBe(0);
      const conClaveNueva = p.cliente();
      expect((await conClaveNueva.auth.signInWithPassword({ email: persona.email, password: "OtraClaveDePrueba.2026!" })).error).toBeNull();
      await expect(crearUsarCodigoRespaldo(p.factorDe(conClaveNueva), p.registro, generadorDispositivos)(
        await p.contextoDe(conClaveNueva), codigos[1]!, { recordar: false, nombreDispositivo: "Chrome" },
      )).resolves.toEqual({});
    } finally {
      await p.borrarPersona(persona.id);
    }
  });
}, 60_000);
