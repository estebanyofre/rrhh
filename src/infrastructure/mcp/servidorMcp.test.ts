import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { DiaCalendarioVista } from "@/application/liquidacion/CalendarioFeriados";
import { crearServidorMcp, type DependenciasServidorMcp } from "./servidorMcp";

const DIAS: readonly DiaCalendarioVista[] = [
  { id: 7, fecha: "2026-01-01", nombre: "Año Nuevo", tipo: "FERIADO_NACIONAL", pagaSiNoTrabaja: false },
];

let cliente: Client | undefined;
let servidor: ReturnType<typeof crearServidorMcp> | undefined;

afterEach(async () => {
  await cliente?.close();
  await servidor?.close();
  cliente = undefined;
  servidor = undefined;
  vi.restoreAllMocks();
});

async function conectar(
  actor: ContextoUsuario,
  consultarCalendarioFeriados: DependenciasServidorMcp["consultarCalendarioFeriados"],
  extra: Partial<DependenciasServidorMcp> = {},
) {
  servidor = crearServidorMcp({
    actor, consultarCalendarioFeriados, auditar: async () => true, ...extra,
  });
  cliente = new Client({ name: "prueba", version: "1" }, { capabilities: {} });
  const [transporteCliente, transporteServidor] = InMemoryTransport.createLinkedPair();
  await Promise.all([servidor.connect(transporteServidor), cliente.connect(transporteCliente)]);
  return { cliente, servidor };
}

function textoDe(resultado: unknown): string {
  const contenido =
    typeof resultado === "object" && resultado !== null && "content" in resultado
      ? (resultado as { content: unknown }).content
      : undefined;
  if (!Array.isArray(contenido)) return "";
  return contenido
    .filter(
      (parte): parte is { type: "text"; text: string } =>
        typeof parte === "object" &&
        parte !== null &&
        (parte as { type?: unknown }).type === "text",
    )
    .map((parte) => parte.text)
    .join("\n");
}

describe("crearServidorMcp (TK-85)", () => {
  it("publica solo consultar_calendario_feriados, anotada como lectura idempotente", async () => {
    const actor = unUsuario({ permisos: ["feriados:administrar"] });
    const consultar = vi.fn().mockResolvedValue(DIAS);
    const { cliente: clienteConectado } = await conectar(actor, consultar);

    const { tools } = await clienteConectado.listTools();
    expect(tools).toHaveLength(1);
    expect(tools[0]).toMatchObject({
      name: "consultar_calendario_feriados",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      inputSchema: { type: "object", required: ["desde", "hasta"] },
    });
    expect(tools[0]!.inputSchema.properties).toHaveProperty("desde");
    expect(tools[0]!.inputSchema.properties).toHaveProperty("hasta");
  });

  it("sin feriados:administrar no publica la herramienta ni consulta el calendario", async () => {
    const actor = unUsuario({ permisos: ["personal:leer"] });
    const consultar = vi.fn().mockResolvedValue(DIAS);
    const { cliente: clienteConectado } = await conectar(actor, consultar);

    expect((await clienteConectado.listTools()).tools).toEqual([]);
    const resultado = await clienteConectado.callTool({
      name: "consultar_calendario_feriados",
      arguments: { desde: "2026-01-01", hasta: "2026-01-31" },
    });
    expect(resultado.isError).toBe(true);
    expect(consultar).not.toHaveBeenCalled();
  });

  it("lee el calendario real inyectado con el actor autenticado y devuelve los días", async () => {
    const actor = unUsuario({ permisos: ["feriados:administrar"] });
    const consultar = vi.fn().mockResolvedValue(DIAS);
    const { cliente: clienteConectado } = await conectar(actor, consultar);

    const resultado = await clienteConectado.callTool({
      name: "consultar_calendario_feriados",
      arguments: { desde: "2026-01-01", hasta: "2026-12-31" },
    });

    expect(consultar).toHaveBeenCalledExactlyOnceWith(actor, "2026-01-01", "2026-12-31");
    expect(resultado.isError).toBeUndefined();
    expect(resultado.structuredContent).toEqual({ dias: DIAS });
    expect(JSON.parse(textoDe(resultado))).toEqual({ dias: DIAS });
  });

  it("rechaza rangos invertidos, fechas inexistentes y rangos de más de 366 días sin consultar", async () => {
    const actor = unUsuario({ permisos: ["feriados:administrar"] });
    const consultar = vi.fn().mockResolvedValue(DIAS);
    const { cliente: clienteConectado } = await conectar(actor, consultar);

    for (const args of [
      { desde: "2026-12-31", hasta: "2026-01-01" },
      { desde: "2026-02-30", hasta: "2026-03-01" },
      // 2026-01-01 a 2027-01-02 inclusive son 367 días: supera el año bisiesto.
      { desde: "2026-01-01", hasta: "2027-01-02" },
    ]) {
      const resultado = await clienteConectado.callTool({
        name: "consultar_calendario_feriados",
        arguments: args,
      });
      expect(resultado.isError).toBe(true);
      expect(textoDe(resultado)).toBe("FER-CALENDARIO-RANGO-INVALIDO");
    }
    expect(consultar).not.toHaveBeenCalled();
  });

  it("traduce errores de dominio por su código y oculta cualquier otro error fuente", async () => {
    const actor = unUsuario({ permisos: ["feriados:administrar"] });
    const consultar = vi
      .fn()
      .mockRejectedValueOnce(new DomainError("AUT-SIN-PERMISO"))
      .mockRejectedValueOnce(new Error("falló la fuente interna con un detalle privado"));
    const { cliente: clienteConectado } = await conectar(actor, consultar);

    const deDominio = await clienteConectado.callTool({
      name: "consultar_calendario_feriados",
      arguments: { desde: "2026-01-01", hasta: "2026-01-31" },
    });
    expect(deDominio.isError).toBe(true);
    expect(textoDe(deDominio)).toBe("AUT-SIN-PERMISO");

    const generico = await clienteConectado.callTool({
      name: "consultar_calendario_feriados",
      arguments: { desde: "2026-01-01", hasta: "2026-01-31" },
    });
    expect(generico.isError).toBe(true);
    expect(textoDe(generico)).not.toContain("fuente interna");
    expect(textoDe(generico)).not.toContain("detalle privado");
  });

  it("publica guardar_dia_calendario solo con escritura y delega con sello y datos normalizados", async () => {
    const actor = unUsuario({ permisos: ["feriados:administrar"] });
    const guardar = vi.fn().mockResolvedValue({
      id: 9, fecha: "2099-04-04", nombre: "Feriado de prueba", tipo: "FERIADO_NACIONAL", repetida: false,
    });
    const { cliente: clienteConectado } = await conectar(actor, vi.fn().mockResolvedValue(DIAS), {
      conexionId: "5", puedeEscribir: true, guardarDiaCalendarioMcp: guardar,
    });

    expect((await clienteConectado.listTools()).tools.map(({ name }) => name))
      .toContain("guardar_dia_calendario");
    const resultado = await clienteConectado.callTool({
      name: "guardar_dia_calendario",
      arguments: {
        fecha: "2099-04-04", nombre: "  Feriado de prueba  ", tipo: "FERIADO_NACIONAL",
        claveIdempotencia: "calendario-2099-04-04",
      },
    });
    expect(resultado.isError).toBeUndefined();
    expect(resultado.structuredContent).toEqual({
      id: 9, fecha: "2099-04-04", nombre: "Feriado de prueba", tipo: "FERIADO_NACIONAL", repetida: false,
    });
    expect(guardar).toHaveBeenCalledExactlyOnceWith(actor, {
      conexionId: "5",
      claveIdempotencia: "calendario-2099-04-04",
      huellaPayload: expect.stringMatching(/^[0-9a-f]{64}$/),
      correlacion: expect.stringMatching(/^[0-9a-f-]{36}$/),
    }, { fecha: "2099-04-04", nombre: "Feriado de prueba", tipo: "FERIADO_NACIONAL", pagaSiNoTrabaja: false });
  });

  it("publica las escrituras acotadas solo con escritura y delega una corrección", async () => {
    const actor = unUsuario({
      perfil: "RRHH",
      permisos: [
        "feriados:administrar", "horas:cargar", "faltas:registrar", "faltas:revisar",
        "vacaciones:solicitar", "vacaciones:aprobar", "personal:escribir", "categorias:administrar",
        "sanciones:registrar", "sanciones:anular",
      ],
    });
    const corregir = vi.fn().mockResolvedValue({
      id: 9, fecha: "2099-04-04", nombre: "Corregido", tipo: "DIA_NO_LABORABLE", repetida: false,
    });
    const { cliente: clienteConectado } = await conectar(actor, vi.fn().mockResolvedValue(DIAS), {
      conexionId: "5",
      puedeEscribir: true,
      guardarDiaCalendarioMcp: vi.fn(),
      corregirDiaCalendarioMcp: corregir,
      eliminarDiaCalendarioMcp: vi.fn(),
      guardarHorasMcp: vi.fn(),
      guardarHorasAdicionalesMcp: vi.fn(),
      registrarFaltaMcp: vi.fn(),
      revisarJustificacionMcp: vi.fn(),
      cancelarSolicitudVacacionesMcp: vi.fn(),
      crearEmpleadoMcp: vi.fn(), editarEmpleadoMcp: vi.fn(),
      cambiarUnidadEmpleadoMcp: vi.fn(), cambiarCategoriaEmpleadoMcp: vi.fn(),
      guardarHorarioMcp: vi.fn(), agregarExcepcionHorarioMcp: vi.fn(), quitarExcepcionHorarioMcp: vi.fn(),
      solicitarVacacionesMcp: vi.fn(), aprobarSolicitudVacacionesMcp: vi.fn(), rechazarSolicitudVacacionesMcp: vi.fn(),
      prepararBajaMcp: vi.fn(), ejecutarBajaMcp: vi.fn(),
      prepararRegistroSancionMcp: vi.fn(), ejecutarRegistroSancionMcp: vi.fn(),
      prepararAnulacionSancionMcp: vi.fn(), ejecutarAnulacionSancionMcp: vi.fn(),
    });
    expect((await clienteConectado.listTools()).tools.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        "guardar_dia_calendario", "corregir_dia_calendario", "eliminar_dia_calendario",
        "cargar_horas_trabajadas", "cargar_horas_adicionales", "registrar_falta",
        "revisar_justificacion", "cancelar_solicitud_vacaciones",
        "crear_empleado", "editar_empleado", "cambiar_unidad_empleado",
        "cambiar_categoria_empleado", "configurar_horario", "agregar_excepcion_horario",
        "quitar_excepcion_horario", "solicitar_vacaciones", "aprobar_solicitud_vacaciones",
        "rechazar_solicitud_vacaciones", "preparar_registrar_baja", "ejecutar_registrar_baja",
        "preparar_registrar_sancion", "ejecutar_registrar_sancion",
        "preparar_anular_sancion", "ejecutar_anular_sancion",
      ]),
    );
    const resultado = await clienteConectado.callTool({
      name: "corregir_dia_calendario",
      arguments: {
        id: 9, nombre: "  Corregido  ", tipo: "DIA_NO_LABORABLE",
        claveIdempotencia: "corregir-2099-04-04",
      },
    });
    expect(resultado.isError).toBeUndefined();
    expect(corregir).toHaveBeenCalledExactlyOnceWith(actor, expect.objectContaining({
      conexionId: "5", claveIdempotencia: "corregir-2099-04-04",
    }), 9, { nombre: "Corregido", tipo: "DIA_NO_LABORABLE", pagaSiNoTrabaja: false });
  });

  it("con conexión de solo lectura no publica ni ejecuta guardar_dia_calendario", async () => {
    const actor = unUsuario({ permisos: ["feriados:administrar"] });
    const guardar = vi.fn();
    const { cliente: clienteConectado } = await conectar(actor, vi.fn().mockResolvedValue(DIAS), {
      conexionId: "5", puedeEscribir: false, guardarDiaCalendarioMcp: guardar,
    });

    expect((await clienteConectado.listTools()).tools.map(({ name }) => name))
      .not.toContain("guardar_dia_calendario");
    expect(guardar).not.toHaveBeenCalled();
  });
});
