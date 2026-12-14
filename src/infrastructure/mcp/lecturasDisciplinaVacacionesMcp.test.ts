import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import type { RegistrarLecturaMcp } from "./registrarLecturaMcp";
import {
  registrarLecturasDisciplinaVacacionesMcp,
  type DependenciasDisciplinaVacacionesMcp,
} from "./lecturasDisciplinaVacacionesMcp";

interface HerramientaCapturada {
  nombre: string;
  titulo: string;
  descripcion: string;
  entrada: z.ZodType;
  autorizada: (actor: ContextoUsuario) => boolean;
  ejecutar: (actor: ContextoUsuario, entrada: never) => Promise<Record<string, unknown>>;
}

function capturar() {
  const herramientas = new Map<string, HerramientaCapturada>();
  const registrar: RegistrarLecturaMcp = <Esquema extends z.ZodType>(herramienta: {
    nombre: string;
    titulo: string;
    descripcion: string;
    entrada: Esquema;
    autorizada: (actor: ContextoUsuario) => boolean;
    ejecutar: (actor: ContextoUsuario, entrada: z.output<Esquema>) => Promise<Record<string, unknown>>;
  }) => {
    herramientas.set(herramienta.nombre, herramienta as unknown as HerramientaCapturada);
  };
  return { registrar, herramientas };
}

function dependenciasFalsas() {
  const listarFaltasMes = vi.fn().mockResolvedValue([
    { id: "1", nombre: "Ana Paz", tipo: "Enfermedad", desde: "2026-02-02", hasta: "2026-02-03", estado: "SIN_JUSTIFICAR", diagnostico: "secreto-medico", archivo: "certificado.pdf", motivo: "secreto" },
    { id: "2", nombre: "Bruno Díaz", tipo: "Llegada tarde", desde: "2026-02-04", hasta: "2026-02-04", estado: "JUSTIFICADA" },
    { id: "3", nombre: "Carla Ruiz", tipo: "Ausencia", desde: "2026-02-10", hasta: "2026-02-11", estado: "SIN_JUSTIFICAR" },
  ]);
  const consultarLegajo = vi.fn().mockResolvedValue([
    { id: "9", titulo: "Enfermedad", desde: "2026-02-02", hasta: "2026-02-03", estado: "SIN_JUSTIFICAR", archivo: "certificado.pdf" },
  ]);
  const opcionesRegistrarFalta = vi.fn().mockResolvedValue({
    empleados: [{ id: "7", nombre: "Ana Paz", secreto: "no-proyectar" }],
    tipos: [{ id: "3", nombre: "Enfermedad", secreto: "no-proyectar" }],
  });
  const consultarSanciones = vi.fn().mockResolvedValue({
    empleados: [{ id: "7", nombre: "Ana Paz" }],
    niveles: [{ id: "1", nombre: "Leve" }],
    sanciones: [
      { id: "5", empleado: "Ana Paz", titulo: "motivo-breve-secreto", nivel: "Leve", aplicacion: "2026-01-10", vencimiento: "2026-07-10", estado: "VIGENTE", descripcion: "detalle-secreto" },
      { id: "6", empleado: "Bruno Díaz", titulo: "otro-motivo-secreto", nivel: "Grave", aplicacion: "2025-01-10", vencimiento: "2025-07-10", estado: "VENCIDA" },
    ],
  });
  const consultarVacacionesEmpleado = vi.fn().mockResolvedValue({
    empleado: { id: 7, legajo: "7", apellido: "Paz", nombres: "Ana" },
    saldos: [{ anioPeriodo: 2026, diasCorresponden: 21, diasUsados: 4, diasPendientes: 17, disponible: true }],
    solicitudes: [
      { id: 11, anioPeriodo: 2026, desde: "2026-07-01", hasta: "2026-07-05", dias: 5, estado: "APROBADA", comentario: "comentario-libre-secreto" },
      { id: 12, anioPeriodo: 2026, desde: "2026-08-03", hasta: "2026-08-04", dias: 2, estado: "SOLICITADA", comentario: null },
    ],
  });
  const consultarCalendario = vi.fn().mockResolvedValue({
    solicitudes: [
      { id: 11, empleadoId: 7, legajo: "7", apellido: "Paz", nombres: "Ana", desde: "2026-07-01", hasta: "2026-07-05", dias: 5, estado: "APROBADA", anioPeriodo: 2026, comentario: "comentario-libre-secreto" },
      { id: 12, empleadoId: 8, legajo: "8", apellido: "Díaz", nombres: "Bruno", desde: "2026-07-06", hasta: "2026-07-07", dias: 2, estado: "SOLICITADA", anioPeriodo: 2026 },
    ],
    ausenciasPorDia: [{ fecha: "2026-07-01", cantidad: 1 }],
  });
  const consultarSolicitudesRevision = vi.fn().mockResolvedValue([
    { id: 11, empleadoId: 7, legajo: "7", apellido: "Paz", nombres: "Ana", unidad: "Administración", anioPeriodo: 2026, desde: "2026-07-01", hasta: "2026-07-05", dias: 5, estado: "SOLICITADA", comentario: "comentario-libre-secreto", motivoRechazo: "motivo-rechazo-secreto" },
    { id: 12, empleadoId: 8, legajo: "8", apellido: "Díaz", nombres: "Bruno", unidad: "Taller", anioPeriodo: 2026, desde: "2026-08-03", hasta: "2026-08-04", dias: 2, estado: "SOLICITADA", comentario: null, motivoRechazo: null },
  ]);

  const dependencias: DependenciasDisciplinaVacacionesMcp = {
    disciplina: { listarFaltasMes, consultarLegajo, consultarSanciones, opcionesRegistrarFalta },
    vacaciones: { consultarVacacionesEmpleado, consultarCalendario, consultarSolicitudesRevision },
  };
  return {
    dependencias,
    listarFaltasMes,
    consultarLegajo,
    consultarSanciones,
    opcionesRegistrarFalta,
    consultarVacacionesEmpleado,
    consultarCalendario,
    consultarSolicitudesRevision,
  };
}

function registrarCon(falsas: ReturnType<typeof dependenciasFalsas>) {
  const { registrar, herramientas } = capturar();
  registrarLecturasDisciplinaVacacionesMcp(registrar, falsas.dependencias);
  return herramientas;
}

function herramienta(herramientas: Map<string, HerramientaCapturada>, nombre: string): HerramientaCapturada {
  const encontrada = herramientas.get(nombre);
  if (!encontrada) throw new Error(`Falta la herramienta ${nombre}`);
  return encontrada;
}

describe("registrarLecturasDisciplinaVacacionesMcp (TK-89)", () => {
  it("registra exactamente las siete lecturas del mapa y ninguna escritura", () => {
    const herramientas = registrarCon(dependenciasFalsas());
    expect([...herramientas.keys()].sort()).toEqual([
      "consultar_calendario_vacaciones",
      "consultar_disciplina_del_legajo",
      "consultar_faltas_del_mes",
      "consultar_opciones_falta",
      "consultar_sanciones",
      "consultar_solicitudes_revision_vacaciones",
      "consultar_vacaciones_empleado",
    ]);
  });

  it("autoriza según los permisos actuales de cada caso de uso, con any/all donde corresponde", () => {
    const herramientas = registrarCon(dependenciasFalsas());
    const soloDisciplina = unUsuario({ permisos: ["disciplina:leer"] });
    const soloPersonal = unUsuario({ permisos: ["personal:leer"] });
    const ambasDisciplina = unUsuario({ permisos: ["disciplina:leer", "personal:leer"] });

    expect(herramienta(herramientas, "consultar_faltas_del_mes").autorizada(soloDisciplina)).toBe(true);
    expect(herramienta(herramientas, "consultar_faltas_del_mes").autorizada(soloPersonal)).toBe(false);
    expect(herramienta(herramientas, "consultar_sanciones").autorizada(soloDisciplina)).toBe(true);
    expect(herramienta(herramientas, "consultar_sanciones").autorizada(soloPersonal)).toBe(false);

    // all: disciplina del legajo exige disciplina:leer y personal:leer.
    expect(herramienta(herramientas, "consultar_disciplina_del_legajo").autorizada(ambasDisciplina)).toBe(true);
    expect(herramienta(herramientas, "consultar_disciplina_del_legajo").autorizada(soloDisciplina)).toBe(false);
    expect(herramienta(herramientas, "consultar_disciplina_del_legajo").autorizada(soloPersonal)).toBe(false);

    // any: vacaciones del empleado admite solicitar o aprobar.
    expect(herramienta(herramientas, "consultar_vacaciones_empleado").autorizada(unUsuario({ permisos: ["vacaciones:solicitar"] }))).toBe(true);
    expect(herramienta(herramientas, "consultar_vacaciones_empleado").autorizada(unUsuario({ permisos: ["vacaciones:aprobar"] }))).toBe(true);
    expect(herramienta(herramientas, "consultar_vacaciones_empleado").autorizada(unUsuario({ permisos: ["vacaciones:leer"] }))).toBe(false);

    expect(herramienta(herramientas, "consultar_calendario_vacaciones").autorizada(unUsuario({ permisos: ["vacaciones:leer"] }))).toBe(true);
    expect(herramienta(herramientas, "consultar_calendario_vacaciones").autorizada(unUsuario({ permisos: ["vacaciones:solicitar"] }))).toBe(false);
    expect(herramienta(herramientas, "consultar_solicitudes_revision_vacaciones").autorizada(unUsuario({ permisos: ["vacaciones:aprobar"] }))).toBe(true);
    expect(herramienta(herramientas, "consultar_solicitudes_revision_vacaciones").autorizada(unUsuario({ permisos: ["vacaciones:leer"] }))).toBe(false);
  });

  it("consulta las faltas de un mes por su inicio, pagina y proyecta sin diagnóstico, motivo ni archivo", async () => {
    const falsas = dependenciasFalsas();
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["disciplina:leer"] });

    const resultado = await herramienta(herramientas, "consultar_faltas_del_mes").ejecutar(
      actor, { mes: "2026-02", limite: 2, desplazamiento: 1 } as never,
    );

    expect(falsas.listarFaltasMes).toHaveBeenCalledExactlyOnceWith(actor, "2026-02-01");
    expect(resultado).toEqual({
      faltas: [
        { id: "2", empleado: "Bruno Díaz", tipo: "Llegada tarde", desde: "2026-02-04", hasta: "2026-02-04", estado: "JUSTIFICADA" },
        { id: "3", empleado: "Carla Ruiz", tipo: "Ausencia", desde: "2026-02-10", hasta: "2026-02-11", estado: "SIN_JUSTIFICAR" },
      ],
      total: 3,
      limite: 2,
      desplazamiento: 1,
    });
    expect(JSON.stringify(resultado)).not.toContain("secreto");
    expect(JSON.stringify(resultado)).not.toContain("certificado.pdf");
  });

  it("rechaza un mes inválido sin consultar y el esquema acota la paginación", async () => {
    const falsas = dependenciasFalsas();
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["disciplina:leer"] });
    const faltas = herramienta(herramientas, "consultar_faltas_del_mes");

    await expect(faltas.ejecutar(actor, { mes: "2026-13" } as never))
      .rejects.toMatchObject({ codigo: "FAL-FECHAS-INVALIDAS" });
    expect(falsas.listarFaltasMes).not.toHaveBeenCalled();
    expect(() => faltas.entrada.parse({ mes: "2026-02", limite: 101 })).toThrow();
    expect(() => faltas.entrada.parse({ mes: "2026-02", limite: 0 })).toThrow();
    expect(() => faltas.entrada.parse({ mes: "2026-02", desplazamiento: -1 })).toThrow();
    expect(() => faltas.entrada.parse({ mes: "2026-2" })).toThrow();
  });

  it("consulta la disciplina del legajo sin exponer el título-motivo de una sanción", async () => {
    const falsas = dependenciasFalsas();
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["disciplina:leer", "personal:leer"] });
    const disciplina = herramienta(herramientas, "consultar_disciplina_del_legajo");

    const deFaltas = await disciplina.ejecutar(actor, { empleadoId: 7, seccion: "faltas" } as never);
    expect(falsas.consultarLegajo).toHaveBeenCalledWith(actor, idDe<"Empleado">(7), "faltas");
    expect(deFaltas).toEqual({
      registros: [{ id: "9", tipo: "Enfermedad", desde: "2026-02-02", hasta: "2026-02-03", estado: "SIN_JUSTIFICAR" }],
      total: 1,
      limite: 50,
      desplazamiento: 0,
    });

    falsas.consultarLegajo.mockResolvedValue([
      { id: "4", titulo: "motivo-breve-secreto", nivel: "Leve", desde: "2026-01-10", hasta: "2026-07-10", estado: "VIGENTE" },
    ]);
    const deSanciones = await disciplina.ejecutar(actor, { empleadoId: 7, seccion: "sanciones" } as never);
    expect(deSanciones).toEqual({
      registros: [{ id: "4", nivel: "Leve", desde: "2026-01-10", hasta: "2026-07-10", estado: "VIGENTE" }],
      total: 1,
      limite: 50,
      desplazamiento: 0,
    });
    expect(JSON.stringify(deSanciones)).not.toContain("motivo-breve-secreto");
  });

  it("devuelve una lista vacía cuando el legajo está fuera del alcance SQL (null de la fuente)", async () => {
    const falsas = dependenciasFalsas();
    falsas.consultarLegajo.mockResolvedValue(null);
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["disciplina:leer", "personal:leer"] });

    const resultado = await herramienta(herramientas, "consultar_disciplina_del_legajo")
      .ejecutar(actor, { empleadoId: 99, seccion: "faltas" } as never);
    expect(resultado).toEqual({ registros: [], total: 0, limite: 50, desplazamiento: 0 });
  });

  it("consulta las sanciones visibles, filtra por estado, pagina y omite opciones de escritura y motivos", async () => {
    const falsas = dependenciasFalsas();
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["disciplina:leer"] });
    const sanciones = herramienta(herramientas, "consultar_sanciones");

    const vencidas = await sanciones.ejecutar(actor, { estado: "VENCIDA" } as never);
    expect(falsas.consultarSanciones).toHaveBeenCalledExactlyOnceWith(actor);
    expect(vencidas).toEqual({
      sanciones: [{ id: "6", empleado: "Bruno Díaz", nivel: "Grave", aplicacion: "2025-01-10", vencimiento: "2025-07-10", estado: "VENCIDA" }],
      total: 1,
      limite: 50,
      desplazamiento: 0,
    });

    const pagina = await sanciones.ejecutar(actor, { limite: 1, desplazamiento: 1 } as never);
    expect(pagina).toMatchObject({ total: 2, limite: 1, desplazamiento: 1 });
    expect(JSON.stringify(pagina)).not.toContain("motivo-breve-secreto");
    expect(JSON.stringify(pagina)).not.toContain("detalle-secreto");
    expect(pagina).not.toHaveProperty("empleados");
    expect(pagina).not.toHaveProperty("niveles");
  });

  it("consulta saldos y solicitudes del empleado (o los propios sin empleadoId) sin comentarios libres", async () => {
    const falsas = dependenciasFalsas();
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["vacaciones:solicitar"] });
    const vacaciones = herramienta(herramientas, "consultar_vacaciones_empleado");

    const propias = await vacaciones.ejecutar(actor, {} as never);
    expect(falsas.consultarVacacionesEmpleado).toHaveBeenCalledWith(actor, null);
    expect(propias).toEqual({
      empleado: { id: 7, legajo: "7", apellido: "Paz", nombres: "Ana" },
      saldos: [{ anioPeriodo: 2026, diasCorresponden: 21, diasUsados: 4, diasPendientes: 17, disponible: true }],
      solicitudes: [
        { id: 11, anioPeriodo: 2026, desde: "2026-07-01", hasta: "2026-07-05", dias: 5, estado: "APROBADA" },
        { id: 12, anioPeriodo: 2026, desde: "2026-08-03", hasta: "2026-08-04", dias: 2, estado: "SOLICITADA" },
      ],
      totalSolicitudes: 2,
      limite: 50,
      desplazamiento: 0,
    });
    expect(JSON.stringify(propias)).not.toContain("comentario-libre-secreto");

    const ajenas = await vacaciones.ejecutar(actor, { empleadoId: 8, limite: 1, desplazamiento: 1 } as never);
    expect(falsas.consultarVacacionesEmpleado).toHaveBeenCalledWith(actor, idDe<"Empleado">(8));
    expect(ajenas).toMatchObject({ totalSolicitudes: 2, limite: 1, desplazamiento: 1 });
    expect(ajenas).toMatchObject({
      solicitudes: [{ id: 12, anioPeriodo: 2026, desde: "2026-08-03", hasta: "2026-08-04", dias: 2, estado: "SOLICITADA" }],
    });
  });

  it("devuelve empleado nulo y listas vacías cuando la fuente responde null fuera de alcance", async () => {
    const falsas = dependenciasFalsas();
    falsas.consultarVacacionesEmpleado.mockResolvedValue(null);
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["vacaciones:aprobar"] });

    const resultado = await herramienta(herramientas, "consultar_vacaciones_empleado")
      .ejecutar(actor, { empleadoId: 99 } as never);
    expect(resultado).toEqual({
      empleado: null, saldos: [], solicitudes: [], totalSolicitudes: 0, limite: 50, desplazamiento: 0,
    });
  });

  it("consulta el calendario de vacaciones acotado a un trimestre, con unidad opcional y solicitudes paginadas", async () => {
    const falsas = dependenciasFalsas();
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["vacaciones:leer"] });
    const calendario = herramienta(herramientas, "consultar_calendario_vacaciones");

    const resultado = await calendario.ejecutar(actor, {
      desde: "2026-07-01", hasta: "2026-09-30", limite: 1, desplazamiento: 1,
    } as never);
    expect(falsas.consultarCalendario).toHaveBeenCalledExactlyOnceWith(actor, "2026-07-01", "2026-09-30", null);
    expect(resultado).toEqual({
      solicitudes: [
        { id: 12, empleadoId: 8, legajo: "8", apellido: "Díaz", nombres: "Bruno", desde: "2026-07-06", hasta: "2026-07-07", dias: 2, estado: "SOLICITADA", anioPeriodo: 2026 },
      ],
      totalSolicitudes: 2,
      limite: 1,
      desplazamiento: 1,
      ausenciasPorDia: [{ fecha: "2026-07-01", cantidad: 1 }],
    });
    expect(JSON.stringify(resultado)).not.toContain("comentario-libre-secreto");

    await calendario.ejecutar(actor, { desde: "2026-07-01", hasta: "2026-07-31", unidadId: 3 } as never);
    expect(falsas.consultarCalendario).toHaveBeenLastCalledWith(actor, "2026-07-01", "2026-07-31", idDe<"UnidadNegocio">(3));
  });

  it("rechaza rangos invertidos, fechas inexistentes o mayores que un trimestre sin consultar", async () => {
    const falsas = dependenciasFalsas();
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["vacaciones:leer"] });
    const calendario = herramienta(herramientas, "consultar_calendario_vacaciones");

    for (const entrada of [
      { desde: "2026-09-01", hasta: "2026-07-01" },
      { desde: "2026-02-30", hasta: "2026-03-01" },
      // 2026-01-01 a 2026-04-02 inclusive son 92 días; un día más supera el trimestre.
      { desde: "2026-01-01", hasta: "2026-04-03" },
    ]) {
      await expect(calendario.ejecutar(actor, entrada as never))
        .rejects.toMatchObject({ codigo: "VAC-FECHAS-INVALIDAS" });
    }
    expect(falsas.consultarCalendario).not.toHaveBeenCalled();

    // El límite inclusivo de 92 días sí consulta.
    await calendario.ejecutar(actor, { desde: "2026-01-01", hasta: "2026-04-02" } as never);
    expect(falsas.consultarCalendario).toHaveBeenCalledExactlyOnceWith(actor, "2026-01-01", "2026-04-02", null);
  });

  it("consulta la cola de revisión por pestaña, pagina y omite comentario y motivo de rechazo", async () => {
    const falsas = dependenciasFalsas();
    const herramientas = registrarCon(falsas);
    const actor = unUsuario({ permisos: ["vacaciones:aprobar"] });
    const revision = herramienta(herramientas, "consultar_solicitudes_revision_vacaciones");

    const resultado = await revision.ejecutar(actor, { pestania: "pendientes", limite: 1 } as never);
    expect(falsas.consultarSolicitudesRevision).toHaveBeenCalledExactlyOnceWith(actor, "pendientes");
    expect(resultado).toEqual({
      solicitudes: [
        { id: 11, empleadoId: 7, legajo: "7", apellido: "Paz", nombres: "Ana", unidad: "Administración", anioPeriodo: 2026, desde: "2026-07-01", hasta: "2026-07-05", dias: 5, estado: "SOLICITADA" },
      ],
      total: 2,
      limite: 1,
      desplazamiento: 0,
    });
    expect(JSON.stringify(resultado)).not.toContain("secreto");
    expect(() => revision.entrada.parse({ pestania: "todas" })).toThrow();
  });
});
