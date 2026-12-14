import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearAutenticarPeticionMcp } from "@/infrastructure/mcp/autenticarPeticionMcp";
import { crearManejadorMcp } from "@/infrastructure/mcp/manejadorMcp";
import { resolverConfiguracionMcp } from "@/infrastructure/mcp/configuracionMcp";
import { crearConsultarCalendario, crearGuardarDiaCalendarioMcp } from "@/application/liquidacion/CalendarioFeriados";
import { DrizzleCalendarioFeriados } from "@/infrastructure/persistence/drizzle/DrizzleCalendarioFeriados";
import { DrizzleLectorConexionMcp } from "@/infrastructure/persistence/drizzle/DrizzleLectorConexionMcp";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { DrizzleGestionConexionesMcp } from "@/infrastructure/persistence/drizzle/DrizzleGestionConexionesMcp";
import { DrizzleActividadMcp } from "@/infrastructure/persistence/drizzle/DrizzleActividadMcp";
import { unUsuario } from "@/testing/usuario";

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
  let conexionId: string | undefined;
  let conexionEscrituraId: string | undefined;
  try {
    const [membresia] = await owner`
      select empresa_id from public.empresa_usuarios
      where usuario_id = ${usuario} and activo and estado = 'ACTIVA' order by empresa_id limit 1
    `;
    if (!membresia) throw new Error("Falta la membresía de prueba");
    await owner`insert into auth.sessions (id, user_id, aal) values (${sesion}, ${usuario}, 'aal1')`;
    const db = drizzle(app);
    const actor = unUsuario({ perfil: "RRHH", id: usuario, empresaId: Number(membresia.empresa_id) });
    const gestor = new DrizzleGestionConexionesMcp(db);
    const clave = await gestor.crearClave(actor, sesion, {
      nombre: "Prueba integración", integracion: "prueba", permisos: ["personal:leer", "feriados:administrar"],
      escritura: false, expiraEn: null,
    });
    conexionId = clave.id;
    const [vista] = (await gestor.listarPropias(actor)).filter(({ id }) => id === conexionId);
    expect(vista).toMatchObject({ id: clave.id, permisos: ["feriados:administrar", "personal:leer"] });
    expect(vista).not.toHaveProperty("secreto");
    expect(vista).not.toHaveProperty("huella_clave");
    const rotada = await gestor.rotarClave(actor, sesion, clave.id);
    expect(rotada.id).toBe(clave.id);
    expect(rotada.secreto).not.toBe(clave.secreto);
    const escritura = await gestor.crearClave(actor, sesion, {
      nombre: "Prueba escritura", integracion: "prueba", permisos: ["feriados:administrar"],
      escritura: true, expiraEn: new Date(Date.now() + 3_600_000),
    });
    conexionEscrituraId = escritura.id;
    await owner`delete from auth.sessions where id = ${sesion}`;
    const lector = new DrizzleLectorConexionMcp(db);
    const contexto = new DrizzleLectorContextoUsuario(db);
    const autenticar = crearAutenticarPeticionMcp({
      verificar: async () => null,
      buscarClave: (huella) => lector.buscarClave(huella),
      buscarOAuth: (claims) => lector.buscarOAuth(claims),
      cargarIdentidad: (id, empresa) => contexto.cargar(id, empresa),
    });
    expect(await autenticar(`Bearer ${clave.secreto}`, "LECTURA")).toBeNull();
    const bearer = `Bearer ${rotada.secreto}`;
    expect(await autenticar(bearer, "LECTURA")).toMatchObject({
      conexionId: clave.id,
      actor: { id: usuario, empresaId: Number(membresia.empresa_id), permisos: new Set(["personal:leer", "feriados:administrar"]) },
    });
    await expect(autenticar(bearer, "ESCRITURA")).rejects.toMatchObject({ codigo: "MCP-ESCRITURA-NO-AUTORIZADA" });

    const configuracion = resolverConfiguracionMcp({
      MCP_PUBLIC_URL: "http://127.0.0.1:13311/mcp",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    });
    if (!configuracion) throw new Error("Falta configuración del recurso de prueba");
    await owner`
      insert into public.calendario_empresa (empresa_id, fecha, nombre, tipo)
      values (${membresia.empresa_id}, '2099-04-04', 'Feriado de integración MCP', 'FERIADO_NACIONAL')
    `;
    const manejar = crearManejadorMcp({
      obtenerConfiguracion: () => configuracion,
      autenticar: (authorization) => autenticar(authorization, "LECTURA"),
      admitir: (autenticado) => new DrizzleActividadMcp(db).admitir(autenticado),
      auditar: (...args) => new DrizzleActividadMcp(db).auditar(...args),
      consultarCalendarioFeriados: crearConsultarCalendario(new DrizzleCalendarioFeriados(db)),
      guardarDiaCalendarioMcp: crearGuardarDiaCalendarioMcp(new DrizzleCalendarioFeriados(db)),
    });
    const cliente = new Client({ name: "prueba-rrhh", version: "1.0.0" });
    const transporte = new StreamableHTTPClientTransport(new URL(configuracion.urlPublica), {
      requestInit: { headers: { Authorization: bearer } },
      fetch: (input, init) => manejar(new Request(input, init)),
    });
    try {
      await cliente.connect(transporte);
      expect((await cliente.listTools()).tools.map(({ name }) => name)).toEqual(["consultar_calendario_feriados"]);
      const opciones = {
        name: "consultar_calendario_feriados",
        arguments: { desde: "2099-04-04", hasta: "2099-04-04" },
      };
      expect(await cliente.callTool(opciones)).toMatchObject({
        structuredContent: { dias: [{ fecha: "2099-04-04", nombre: "Feriado de integración MCP" }] },
      });
      const [evento] = await owner`
        select datos_nuevos from public.auditoria_eventos
        where entidad = 'conexiones_mcp' and accion = 'OPERACION_MCP' and entidad_id = ${clave.id}
      `;
      expect(evento?.datos_nuevos).toEqual({
        empresa_id: Number(membresia.empresa_id),
        operacion: "consultar_calendario_feriados",
        resultado: "OK",
        correlacion: expect.any(String),
        registro: null,
      });

      const clienteEscritura = new Client({ name: "prueba-escritura-rrhh", version: "1.0.0" });
      const transporteEscritura = new StreamableHTTPClientTransport(new URL(configuracion.urlPublica), {
        requestInit: { headers: { Authorization: `Bearer ${escritura.secreto}` } },
        fetch: (input, init) => manejar(new Request(input, init)),
      });
      try {
        await clienteEscritura.connect(transporteEscritura);
        expect((await clienteEscritura.listTools()).tools.map(({ name }) => name))
          .toContain("guardar_dia_calendario");
        const argumentosEscritura = {
          fecha: "2099-04-05",
          nombre: "Feriado escrito MCP",
          tipo: "FERIADO_NACIONAL",
          claveIdempotencia: "integracion-2099-04-05",
        };
        const primera = await clienteEscritura.callTool({
          name: "guardar_dia_calendario", arguments: argumentosEscritura,
        });
        expect(primera.isError).toBeUndefined();
        expect(primera.structuredContent).toMatchObject({
          fecha: "2099-04-05", nombre: "Feriado escrito MCP", tipo: "FERIADO_NACIONAL", repetida: false,
        });
        const idGuardado = (primera.structuredContent as { id: number }).id;

        const repetida = await clienteEscritura.callTool({
          name: "guardar_dia_calendario", arguments: argumentosEscritura,
        });
        expect(repetida.structuredContent).toMatchObject({ id: idGuardado, repetida: true });

        const conflicto = await clienteEscritura.callTool({
          name: "guardar_dia_calendario",
          arguments: { ...argumentosEscritura, nombre: "Otro nombre" },
        });
        expect(conflicto.isError).toBe(true);
        expect(JSON.stringify(conflicto)).toContain("MCP-IDEMPOTENCIA-CONFLICTO");

        const duplicado = await clienteEscritura.callTool({
          name: "guardar_dia_calendario",
          arguments: { ...argumentosEscritura, claveIdempotencia: "integracion-2099-04-05-b" },
        });
        expect(duplicado.isError).toBe(true);
        expect(JSON.stringify(duplicado)).toContain("FER-CALENDARIO-DUPLICADO");

        const [cantidad] = await owner`
          select count(*)::int as cantidad from public.calendario_empresa
          where empresa_id = ${membresia.empresa_id} and fecha = '2099-04-05'`;
        expect(cantidad).toMatchObject({ cantidad: 1 });
        const eventos = await owner`
          select datos_nuevos->>'resultado' as resultado from public.auditoria_eventos
          where entidad = 'conexiones_mcp' and accion = 'OPERACION_MCP' and entidad_id = ${escritura.id}
          order by id`;
        expect(eventos.map(({ resultado }) => resultado)).toEqual(expect.arrayContaining(["OK", "REPETIDA"]));
      } finally {
        await clienteEscritura.close();
        await owner`delete from public.calendario_empresa where empresa_id = ${membresia.empresa_id}
          and fecha = '2099-04-05' and nombre = 'Feriado escrito MCP'`;
      }

      await gestor.revocar(actor, clave.id);
      expect(await autenticar(bearer, "LECTURA")).toBeNull();
      await expect(cliente.callTool(opciones)).rejects.toThrow();
    } finally {
      await cliente.close();
      await owner`delete from public.calendario_empresa where empresa_id = ${membresia.empresa_id}
        and fecha = '2099-04-04' and nombre = 'Feriado de integración MCP'`;
    }
  } finally {
    try {
      if (conexionId) await owner`delete from private.conexiones_mcp where id = ${conexionId}`;
      if (conexionEscrituraId) await owner`delete from private.conexiones_mcp where id = ${conexionEscrituraId}`;
      await owner`delete from auth.sessions where id = ${sesion}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
