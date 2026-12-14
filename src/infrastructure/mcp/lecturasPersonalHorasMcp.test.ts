import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoEnListado } from "@/application/personal/ListarEmpleados";
import type { LegajoDetalle } from "@/application/personal/ConsultarLegajo";
import type { HorarioLegajoVista } from "@/application/personal/ConsultarHorario";
import type {
  DetalleHorasEmpleado, ResumenHorasEmpleado, SerieJornadaNocturna,
} from "@/application/liquidacion/HorasTrabajadas";
import type { HorasAdicionalesVista } from "@/application/liquidacion/ConsultarHorasAdicionales";
import type { ConfirmacionFeriadoVista } from "@/application/liquidacion/CalendarioFeriados";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, uuidDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import type { RegistrarLecturaMcp } from "./registrarLecturaMcp";
import {
  registrarLecturasPersonalHorasMcp,
  type DependenciasPersonalHorasMcp,
} from "./lecturasPersonalHorasMcp";

/**
 * TK-89: herramientas MCP de lectura de personal/horario y horas/feriados.
 * El registrador es un falso local que solo captura las herramientas: el
 * cableado real (servidor, auditoría y transporte) es del padre.
 */
interface HerramientaCapturada {
  readonly nombre: string;
  readonly titulo: string;
  readonly descripcion: string;
  readonly entrada: z.ZodType;
  readonly autorizada: (actor: ContextoUsuario) => boolean;
  readonly ejecutar: (
    actor: ContextoUsuario, entrada: unknown,
  ) => Promise<Record<string, unknown>>;
}

function dependenciasBase() {
  return {
    listarEmpleados: vi.fn().mockResolvedValue([]),
    filtrosEmpleados: vi.fn().mockResolvedValue({ unidades: [], categorias: [] }),
    opcionesAltaEmpleado: vi.fn().mockResolvedValue({
      empresaId: "999", unidades: [], categorias: [], formasPago: [],
    }),
    consultarLegajo: vi.fn().mockResolvedValue(null),
    consultarHorario: vi.fn().mockResolvedValue(null),
    buscarEmpleadosParaSeleccion: vi.fn().mockResolvedValue({
      resultados: [], total: 0, pagina: 1, paginas: 1,
    }),
    consultarResumenHoras: vi.fn().mockResolvedValue([]),
    consultarDetalleHoras: vi.fn().mockResolvedValue(null),
    consultarHorasAdicionales: vi.fn().mockResolvedValue(null),
    consultarConfirmacionFeriado: vi.fn().mockResolvedValue(null),
    consultarConfirmacionesFeriado: vi.fn().mockResolvedValue([]),
  };
}

function cargar(dependenciasDesdePrueba: ReturnType<typeof dependenciasBase>) {
  const herramientas: HerramientaCapturada[] = [];
  const registrar: RegistrarLecturaMcp = <Esquema extends z.ZodType>(herramienta: {
    nombre: string;
    titulo: string;
    descripcion: string;
    entrada: Esquema;
    autorizada: (actor: ContextoUsuario) => boolean;
    ejecutar: (
      actor: ContextoUsuario, entrada: z.output<Esquema>,
    ) => Promise<Record<string, unknown>>;
  }) => {
    herramientas.push({
      nombre: herramienta.nombre,
      titulo: herramienta.titulo,
      descripcion: herramienta.descripcion,
      entrada: herramienta.entrada,
      autorizada: herramienta.autorizada,
      ejecutar: (actor, entrada) => herramienta.ejecutar(actor, entrada as z.output<Esquema>),
    });
  };
  registrarLecturasPersonalHorasMcp(
    registrar,
    dependenciasDesdePrueba as unknown as DependenciasPersonalHorasMcp,
  );
  const buscar = (nombre: string) => {
    const herramienta = herramientas.find((h) => h.nombre === nombre);
    if (!herramienta) throw new Error(`Falta la herramienta ${nombre}`);
    return herramienta;
  };
  const ejecutar = (nombre: string, actor: ContextoUsuario, args: Record<string, unknown>) => {
    const herramienta = buscar(nombre);
    return herramienta.ejecutar(actor, herramienta.entrada.parse(args));
  };
  return { herramientas, buscar, ejecutar };
}

function empleadoEnListado(documento: string, extra: Partial<EmpleadoEnListado> = {}): EmpleadoEnListado {
  return {
    id: "7",
    legajo: "0042",
    nombres: "Ana",
    apellido: "Paz",
    dni: documento,
    unidad: "Planta",
    categoria: "Operario",
    fechaIngreso: "2024-02-01",
    fechaEgreso: null,
    ...extra,
  };
}

function resumenHoras(extra: Partial<ResumenHorasEmpleado> = {}): ResumenHorasEmpleado {
  return {
    empleadoId: 7,
    legajo: "0042",
    nombreCompleto: "Ana Paz",
    categoria: "Operario",
    modalidad: "HORARIA",
    propuesta: {
      horasPagables: 160,
      horasAdicionales: 2,
      horasPropuestas: 162,
      recargoHoras: [{ tipo: "HABIL", horas: 2, milesimas: 50000, importeCentavos: 9999 }],
      esEstimacion: true,
      importeAdicionalesCentavos: 9999,
    },
    guardado: {
      horas: 162, origen: "HORARIO", motivo: "CONFIRMACION",
      corregidoEn: "2026-02-01T10:00:00-03:00",
    },
    estado: "CONFIRMADA",
    desfasado: false,
    pagadaCongelada: false,
    importeAdicionalesCentavos: 9999,
    horasExtra: {
      estado: "OK",
      motivo: null,
      criterio: "DIARIO",
      umbralMinutos: 480,
      minutosEfectivos: 9600,
      minutosExtra: 120,
      horasExtra: 2,
      valorHoraBaseCentavos: 12345,
      detallePorRecargo: [{
        tipo: "HABIL", minutosExtra: 120, horasExtra: 2, milesimas: 50000,
        importeCentavos: 8888, importeBrutoCentavos: 8888,
      }],
      detallePorFecha: [{ fecha: "2026-01-05", minutosEfectivos: 600, minutosExtra: 120 }],
      importeExtraCentavos: 8888,
      importeBrutoCentavos: 8888,
    },
    ...extra,
  };
}

function serieNocturna(): SerieJornadaNocturna {
  return {
    minutosTotales: 600,
    minutosNocturnos: 120,
    minutosDiurnos: 480,
    horasNocturnas: 2,
    minutosMixtaEquivalentes: 16,
    cantidadJornadas: 1,
    cantidadDiurnas: 0,
    cantidadMixtas: 1,
    cantidadIntegramenteNocturnas: 0,
    cantidadQueExcedenLimiteIntegra: 0,
    limiteIntegraMinutos: 420,
    limiteIntegraAplica: true,
    minutosAdicionalesSinTramo: 0,
    jornadas: [{
      fecha: "2026-01-05",
      tipo: "MIXTA",
      minutosTotales: 600,
      minutosNocturnos: 120,
      minutosDiurnos: 480,
      horasNocturnas: 2,
      minutosMixtaEquivalentes: 16,
      limiteIntegraMinutos: 420,
      limiteIntegraAplica: true,
      minutosSobreLimiteIntegra: 0,
      excedeLimiteIntegra: false,
    }],
    detallePorFecha: [{ fecha: "2026-01-05", minutosTotales: 600, minutosNocturnos: 120, minutosDiurnos: 480 }],
  };
}

function confirmacion(extra: Partial<ConfirmacionFeriadoVista> = {}): ConfirmacionFeriadoVista {
  return {
    confirmacionId: 11,
    empleadoId: idDe<"Empleado">(7),
    calendarioId: 3,
    fecha: "2026-12-25",
    tipo: "FERIADO_NACIONAL",
    nombre: "Navidad",
    tramos: [{ desde: 480, hasta: 720 }],
    minutosEfectivos: 240,
    estado: "CONFIRMADA_CON_TRABAJO",
    motivo: "Turno mañana confirmado",
    confirmadoPor: uuidDe<"Usuario">("00000000-0000-4000-8000-000000000099"),
    confirmadoEn: "2026-12-26T12:00:00Z",
    ...extra,
  };
}

describe("registrarLecturasPersonalHorasMcp (TK-89)", () => {
  it("registra solo el catálogo de lectura de personal/horario y horas/feriados, sin duplicar el calendario", () => {
    const { herramientas } = cargar(dependenciasBase());

    expect(herramientas.map((h) => h.nombre)).toEqual([
      "buscar_empleados",
      "consultar_filtros_empleados",
      "consultar_opciones_alta",
      "buscar_empleados_para_seleccion",
      "consultar_legajo",
      "consultar_horario",
      "consultar_resumen_horas",
      "consultar_detalle_horas",
      "consultar_horas_adicionales",
      "consultar_confirmacion_feriado",
      "consultar_confirmaciones_feriado",
    ]);
    expect(herramientas.map((h) => h.nombre)).not.toContain("consultar_calendario_feriados");
    for (const herramienta of herramientas) {
      expect(herramienta.titulo.length).toBeGreaterThan(0);
      expect(herramienta.descripcion.length).toBeGreaterThan(0);
    }
  });

  it("autoriza cada herramienta con el permiso efectivo de su caso de uso", () => {
    const { buscar } = cargar(dependenciasBase());
    const sinPermisos = unUsuario({ permisos: [] });
    const soloPersonal = unUsuario({ permisos: ["personal:leer"] });
    const soloHoras = unUsuario({ permisos: ["horas:cargar"] });
    const soloFeriados = unUsuario({ permisos: ["feriados:administrar"] });
    const soloVacaciones = unUsuario({ permisos: ["vacaciones:aprobar"] });

    for (const nombre of [
      "buscar_empleados", "consultar_filtros_empleados", "consultar_legajo", "consultar_horario",
    ]) {
      expect(buscar(nombre).autorizada(soloPersonal), nombre).toBe(true);
      expect(buscar(nombre).autorizada(sinPermisos), nombre).toBe(false);
      expect(buscar(nombre).autorizada(soloHoras), nombre).toBe(false);
    }
    for (const nombre of [
      "consultar_resumen_horas", "consultar_detalle_horas", "consultar_horas_adicionales",
    ]) {
      expect(buscar(nombre).autorizada(soloHoras), nombre).toBe(true);
      expect(buscar(nombre).autorizada(soloPersonal), nombre).toBe(false);
    }
    for (const nombre of ["consultar_confirmacion_feriado", "consultar_confirmaciones_feriado"]) {
      expect(buscar(nombre).autorizada(soloFeriados), nombre).toBe(true);
      expect(buscar(nombre).autorizada(sinPermisos), nombre).toBe(false);
    }
    // La búsqueda para seleccionar se anuncia si el actor puede ejercer algún propósito.
    expect(buscar("buscar_empleados_para_seleccion").autorizada(soloPersonal)).toBe(false);
    expect(buscar("buscar_empleados_para_seleccion").autorizada(soloHoras)).toBe(true);
    expect(buscar("buscar_empleados_para_seleccion").autorizada(soloVacaciones)).toBe(true);
  });

  it("buscar_empleados delega en personal.listarEmpleados, pagina en transporte y omite el DNI", async () => {
    const dependencias = dependenciasBase();
    dependencias.listarEmpleados.mockResolvedValue([
      empleadoEnListado("30111222"),
      empleadoEnListado("30222333", { id: "8", legajo: "0043", apellido: "Ruiz" }),
      empleadoEnListado("30333444", { id: "9", legajo: "0044", apellido: "Sosa" }),
    ]);
    const actor = unUsuario({ permisos: ["personal:leer"] });
    const { ejecutar } = cargar(dependencias);

    const resultado = await ejecutar("buscar_empleados", actor, {
      busqueda: "paz", unidadId: 2, categoriaId: 3, estado: "activo", pagina: 2, limite: 2,
    });

    expect(dependencias.listarEmpleados).toHaveBeenCalledExactlyOnceWith(actor, "paz", {
      unidadId: "2", categoriaId: "3", estado: "activo",
    });
    expect(resultado).toEqual({
      empleados: [{
        id: "9", legajo: "0044", nombres: "Ana", apellido: "Sosa", unidad: "Planta",
        categoria: "Operario", fechaIngreso: "2024-02-01", fechaEgreso: null,
      }],
      total: 3,
      pagina: 2,
      limite: 2,
      paginas: 2,
    });
    expect(JSON.stringify(resultado)).not.toContain("30111222");
    expect(JSON.stringify(resultado)).not.toContain("dni");
  });

  it("buscar_empleados usa página 1 y límite por defecto cuando no se piden", async () => {
    const dependencias = dependenciasBase();
    dependencias.listarEmpleados.mockResolvedValue([empleadoEnListado("30111222")]);
    const actor = unUsuario({ permisos: ["personal:leer"] });
    const { ejecutar } = cargar(dependencias);

    const resultado = await ejecutar("buscar_empleados", actor, {});

    expect(resultado).toMatchObject({ total: 1, pagina: 1, limite: 50, paginas: 1 });
    expect(dependencias.listarEmpleados).toHaveBeenCalledExactlyOnceWith(actor, "", {});
  });

  it("consultar_filtros_empleados devuelve las opciones de los filtros sin datos personales", async () => {
    const dependencias = dependenciasBase();
    dependencias.filtrosEmpleados.mockResolvedValue({
      unidades: [{ id: "2", nombre: "Planta" }],
      categorias: [{ id: "3", nombre: "Operario" }],
    });
    const actor = unUsuario({ permisos: ["personal:leer"] });
    const { ejecutar } = cargar(dependencias);

    await expect(ejecutar("consultar_filtros_empleados", actor, {})).resolves.toEqual({
      unidades: [{ id: "2", nombre: "Planta" }],
      categorias: [{ id: "3", nombre: "Operario" }],
    });
    expect(dependencias.filtrosEmpleados).toHaveBeenCalledExactlyOnceWith(actor);
  });

  it("buscar_empleados_para_seleccion reutiliza la búsqueda paginada en base y excluye el propósito de invitación", async () => {
    const dependencias = dependenciasBase();
    dependencias.buscarEmpleadosParaSeleccion.mockResolvedValue({
      resultados: [{ id: "7", legajo: "0042", apellido: "Paz", nombres: "Ana" }],
      total: 21,
      pagina: 2,
      paginas: 3,
    });
    const actor = unUsuario({ permisos: ["horas:cargar"] });
    const { ejecutar, buscar } = cargar(dependencias);

    await expect(ejecutar("buscar_empleados_para_seleccion", actor, {
      proposito: "horas", busqueda: "ana", pagina: 2,
    })).resolves.toEqual({
      resultados: [{ id: "7", legajo: "0042", apellido: "Paz", nombres: "Ana" }],
      total: 21,
      pagina: 2,
      paginas: 3,
    });
    expect(dependencias.buscarEmpleadosParaSeleccion)
      .toHaveBeenCalledExactlyOnceWith(actor, "horas", "ana", 2);
    expect(() => buscar("buscar_empleados_para_seleccion").entrada.parse({ proposito: "invitacion" }))
      .toThrow();
  });

  it("consultar_legajo omite DNI y contacto, conserva la historia reciente y marca el no encontrado", async () => {
    const dependencias = dependenciasBase();
    const legajo: LegajoDetalle = {
      ...empleadoEnListado("30111222"),
      telefono: "11-5555-0001",
      regimenLaboral: null,
      formaPago: null,
      porcentajeMt: null,
      servicioValidado: false,
      registracionEstado: "PENDIENTE",
      registracionConstancia: null,
      finPrueba: null,
      antiguedadReconocidaDias: 0,
      historia: [{
        id: "unidad-1", tipo: "UNIDAD", nombre: "Planta", desde: "2024-02-01", hasta: null,
      }],
    };
    dependencias.consultarLegajo.mockResolvedValue(legajo);
    const actor = unUsuario({ permisos: ["personal:leer"] });
    const { ejecutar } = cargar(dependencias);

    const resultado = await ejecutar("consultar_legajo", actor, { empleadoId: 7 });

    expect(dependencias.consultarLegajo.mock.calls[0]?.[0]).toBe(actor);
    expect(Number(dependencias.consultarLegajo.mock.calls[0]?.[1])).toBe(7);
    expect(resultado).toEqual({
      encontrado: true,
      empleado: {
        id: "7", legajo: "0042", nombres: "Ana", apellido: "Paz", unidad: "Planta",
        categoria: "Operario", fechaIngreso: "2024-02-01", fechaEgreso: null,
        historia: [{
          id: "unidad-1", tipo: "UNIDAD", nombre: "Planta", desde: "2024-02-01", hasta: null,
        }],
      },
    });
    expect(JSON.stringify(resultado)).not.toContain("30111222");
    expect(JSON.stringify(resultado)).not.toContain("11-5555-0001");

    dependencias.consultarLegajo.mockResolvedValue(null);
    await expect(ejecutar("consultar_legajo", actor, { empleadoId: 99 })).resolves.toEqual({
      encontrado: false,
    });
  });

  it("consultar_horario devuelve las vigencias del legajo en alcance y marca el no encontrado", async () => {
    const dependencias = dependenciasBase();
    const horario: HorarioLegajoVista = {
      empleadoId: idDe<"Empleado">(7),
      legajo: "0042",
      nombreCompleto: "Ana Paz",
      vigencias: [{
        id: 1,
        vigenteDesde: "2026-01-01",
        vigenteHasta: null,
        semanasCiclo: 1,
        reglasSemanales: [{ diaSemana: 1, semanaCiclo: 1, tramos: [{ desde: 480, hasta: 1080 }] }],
        reglasMensuales: [],
        excepciones: [{ fecha: "2026-01-06", sinJornada: true, tramos: [] }],
        motivo: null,
      }],
    };
    dependencias.consultarHorario.mockResolvedValue(horario);
    const actor = unUsuario({ permisos: ["personal:leer"] });
    const { ejecutar } = cargar(dependencias);

    await expect(ejecutar("consultar_horario", actor, { empleadoId: 7 })).resolves.toEqual({
      encontrado: true,
      horario: {
        ...horario,
        vigencias: horario.vigencias.map((vigencia) => {
          const { motivo: _motivo, ...sinMotivo } = vigencia;
          return sinMotivo;
        }),
      },
    });
    expect(Number(dependencias.consultarHorario.mock.calls[0]?.[1])).toBe(7);

    dependencias.consultarHorario.mockResolvedValue(null);
    await expect(ejecutar("consultar_horario", actor, { empleadoId: 99 })).resolves.toEqual({
      encontrado: false,
    });
  });

  it("consultar_resumen_horas proyecta minutos y estado sin importe alguno, por página", async () => {
    const dependencias = dependenciasBase();
    dependencias.consultarResumenHoras.mockResolvedValue([
      resumenHoras(),
      resumenHoras({ empleadoId: 8, legajo: "0043", nombreCompleto: "Luis Ruiz" }),
    ]);
    const actor = unUsuario({ permisos: ["horas:cargar"] });
    const { ejecutar } = cargar(dependencias);

    const resultado = await ejecutar("consultar_resumen_horas", actor, {
      anio: 2026, mes: 1, pagina: 2, limite: 1,
    });

    expect(dependencias.consultarResumenHoras).toHaveBeenCalledExactlyOnceWith(actor, 2026, 1);
    expect(resultado).toMatchObject({ anio: 2026, mes: 1, total: 2, pagina: 2, limite: 1, paginas: 2 });
    expect(resultado.resumenes).toEqual([{
      empleadoId: 8,
      legajo: "0043",
      nombreCompleto: "Luis Ruiz",
      categoria: "Operario",
      modalidad: "HORARIA",
      propuesta: {
        horasPagables: 160,
        horasAdicionales: 2,
        horasPropuestas: 162,
        esEstimacion: true,
        recargoHoras: [{ tipo: "HABIL", horas: 2, milesimas: 50000 }],
      },
      guardado: { horas: 162, origen: "HORARIO" },
      estado: "CONFIRMADA",
      desfasado: false,
      pagadaCongelada: false,
      horasExtra: {
        estado: "OK",
        motivo: null,
        criterio: "DIARIO",
        umbralMinutos: 480,
        minutosEfectivos: 9600,
        minutosExtra: 120,
        horasExtra: 2,
        detallePorRecargo: [{ tipo: "HABIL", minutosExtra: 120, horasExtra: 2, milesimas: 50000 }],
        detallePorFecha: [{ fecha: "2026-01-05", minutosEfectivos: 600, minutosExtra: 120 }],
      },
    }]);
    const texto = JSON.stringify(resultado);
    expect(texto).not.toContain("importe");
    expect(texto).not.toContain("Centavos");
    expect(texto).not.toContain("9999");
    expect(texto).not.toContain("8888");
    expect(texto).not.toContain("empresaId");
  });

  it("consultar_detalle_horas agrega las fechas del mes y la jornada nocturna sin importes ni jornadas crudas", async () => {
    const dependencias = dependenciasBase();
    const detalle: DetalleHorasEmpleado = {
      ...resumenHoras(),
      jornadaNocturna: {
        estado: "OK",
        esEstimacion: true,
        programada: serieNocturna(),
        efectiva: serieNocturna(),
        franjasAplicadas: [{
          desdeMinutos: 1320, hastaMinutos: 360, origen: "LEGAL",
          primeraFecha: "2026-01-05", ultimaFecha: "2026-01-05",
        }],
        feriadosNacionales: [{ fecha: "2026-01-01", nombre: "Año Nuevo", confirmacion: "SIN_CONFIRMAR" }],
      },
      fechas: [{
        fecha: "2026-01-05",
        programados: 10,
        pagables: 10,
        motivoNoPagable: null,
        enVacaciones: false,
        esFeriado: false,
        adicionales: 0,
        propuesta: 10,
        minutosExtra: 120,
        minutosNocturnosEfectivos: 120,
        tipoJornadaNocturnaEfectiva: "MIXTA",
      }],
    };
    dependencias.consultarDetalleHoras.mockResolvedValue(detalle);
    const actor = unUsuario({ permisos: ["horas:cargar"] });
    const { ejecutar } = cargar(dependencias);

    const resultado = await ejecutar("consultar_detalle_horas", actor, {
      empleadoId: 7, anio: 2026, mes: 1,
    });

    expect(Number(dependencias.consultarDetalleHoras.mock.calls[0]?.[1])).toBe(7);
    expect(dependencias.consultarDetalleHoras.mock.calls[0]?.slice(2)).toEqual([2026, 1]);
    const detalleSalida = resultado.detalle as Record<string, unknown>;
    const { motivoNoPagable: _motivoSinCobertura, ...fechaBase } = detalle.fechas[0]! as Record<string, unknown>;
    expect(detalleSalida.fechas).toEqual([fechaBase]);
    const textoSinMotivos = JSON.stringify(resultado);
    expect(textoSinMotivos).not.toContain("CONFIRMACION");
    expect(textoSinMotivos).not.toContain("Cierre");
    expect(textoSinMotivos).not.toContain("Apoyo");
    expect(textoSinMotivos).not.toContain("Apertura");
    const nocturna = detalleSalida.jornadaNocturna as Record<string, unknown>;
    const programada = nocturna.programada as Record<string, unknown>;
    expect(programada).not.toHaveProperty("jornadas");
    expect(programada.detallePorFecha).toEqual([
      { fecha: "2026-01-05", minutosTotales: 600, minutosNocturnos: 120, minutosDiurnos: 480 },
    ]);
    expect(JSON.stringify(resultado)).not.toContain("importe");
    expect(JSON.stringify(resultado)).not.toContain("Centavos");

    dependencias.consultarDetalleHoras.mockResolvedValue(null);
    await expect(ejecutar("consultar_detalle_horas", actor, {
      empleadoId: 99, anio: 2026, mes: 1,
    })).resolves.toEqual({ encontrado: false });
  });

  it("consultar_horas_adicionales pagina las cargas del legajo y marca el no encontrado", async () => {
    const dependencias = dependenciasBase();
    const vista: HorasAdicionalesVista = {
      empleadoId: idDe<"Empleado">(7),
      legajo: "0042",
      nombreCompleto: "Ana Paz",
      cargas: [
        { id: 3, fecha: "2026-01-20", modo: "MINUTOS", minutos: 60, tramo: null, motivo: "Cierre" },
        { id: 2, fecha: "2026-01-10", modo: "TRAMO", minutos: null, tramo: { desde: 480, hasta: 600 }, motivo: "Apoyo" },
        { id: 1, fecha: "2026-01-02", modo: "MINUTOS", minutos: 30, tramo: null, motivo: "Apertura" },
      ],
    };
    dependencias.consultarHorasAdicionales.mockResolvedValue(vista);
    const actor = unUsuario({ permisos: ["horas:cargar"] });
    const { ejecutar } = cargar(dependencias);

    await expect(ejecutar("consultar_horas_adicionales", actor, {
      empleadoId: 7, pagina: 2, limite: 2,
    })).resolves.toEqual({
      encontrado: true,
      empleadoId: 7,
      legajo: "0042",
      nombreCompleto: "Ana Paz",
      cargas: [{ id: 1, fecha: "2026-01-02", modo: "MINUTOS", minutos: 30, tramo: null }],
      total: 3,
      pagina: 2,
      limite: 2,
      paginas: 2,
    });

    dependencias.consultarHorasAdicionales.mockResolvedValue(null);
    await expect(ejecutar("consultar_horas_adicionales", actor, { empleadoId: 99 }))
      .resolves.toEqual({ encontrado: false });
  });

  it("consultar_confirmacion_feriado omite motivo, autor e identificador interno y marca el no encontrado", async () => {
    const dependencias = dependenciasBase();
    dependencias.consultarConfirmacionFeriado.mockResolvedValue(confirmacion());
    const actor = unUsuario({ permisos: ["feriados:administrar"] });
    const { ejecutar } = cargar(dependencias);

    const resultado = await ejecutar("consultar_confirmacion_feriado", actor, {
      empleadoId: 7, calendarioId: 3,
    });

    expect(Number(dependencias.consultarConfirmacionFeriado.mock.calls[0]?.[1])).toBe(7);
    expect(dependencias.consultarConfirmacionFeriado.mock.calls[0]?.[2]).toBe(3);
    expect(resultado).toEqual({
      encontrado: true,
      confirmacion: {
        empleadoId: 7,
        calendarioId: 3,
        fecha: "2026-12-25",
        tipo: "FERIADO_NACIONAL",
        nombre: "Navidad",
        estado: "CONFIRMADA_CON_TRABAJO",
        tramos: [{ desde: 480, hasta: 720 }],
        minutosEfectivos: 240,
      },
    });
    expect(JSON.stringify(resultado)).not.toContain("Turno mañana confirmado");
    expect(JSON.stringify(resultado)).not.toContain("00000000-0000-4000-8000-000000000099");
    expect(JSON.stringify(resultado)).not.toContain("confirmacionId");

    dependencias.consultarConfirmacionFeriado.mockResolvedValue(null);
    await expect(ejecutar("consultar_confirmacion_feriado", actor, {
      empleadoId: 7, calendarioId: 4,
    })).resolves.toEqual({ encontrado: false });
  });

  it("consultar_confirmaciones_feriado pagina las confirmaciones del feriado con la misma proyección", async () => {
    const dependencias = dependenciasBase();
    dependencias.consultarConfirmacionesFeriado.mockResolvedValue([
      confirmacion(),
      confirmacion({ empleadoId: idDe<"Empleado">(8), estado: "CONFIRMADA_SIN_TRABAJO", tramos: [], minutosEfectivos: 0 }),
      confirmacion({ empleadoId: idDe<"Empleado">(9) }),
    ]);
    const actor = unUsuario({ permisos: ["feriados:administrar"] });
    const { ejecutar } = cargar(dependencias);

    const resultado = await ejecutar("consultar_confirmaciones_feriado", actor, {
      calendarioId: 3, pagina: 2, limite: 2,
    });

    expect(dependencias.consultarConfirmacionesFeriado).toHaveBeenCalledExactlyOnceWith(actor, 3);
    expect(resultado).toMatchObject({ calendarioId: 3, total: 3, pagina: 2, limite: 2, paginas: 2 });
    expect(resultado.confirmaciones).toEqual([{
      empleadoId: 9,
      calendarioId: 3,
      fecha: "2026-12-25",
      tipo: "FERIADO_NACIONAL",
      nombre: "Navidad",
      estado: "CONFIRMADA_CON_TRABAJO",
      tramos: [{ desde: 480, hasta: 720 }],
      minutosEfectivos: 240,
    }]);
    expect(JSON.stringify(resultado)).not.toContain("confirmadoPor");
  });

  it("propaga el error de dominio del caso de uso sin traducirlo acá", async () => {
    const dependencias = dependenciasBase();
    dependencias.listarEmpleados.mockRejectedValue(new DomainError("AUT-SIN-PERMISO"));
    const actor = unUsuario({ permisos: [] });
    const { ejecutar } = cargar(dependencias);

    await expect(ejecutar("buscar_empleados", actor, {})).rejects.toMatchObject({
      codigo: "AUT-SIN-PERMISO",
    });
  });

  it("acota período, identificadores y paginación en el esquema de entrada", () => {
    const { buscar } = cargar(dependenciasBase());

    expect(() => buscar("consultar_resumen_horas").entrada.parse({ anio: 2026, mes: 13 })).toThrow();
    expect(() => buscar("consultar_resumen_horas").entrada.parse({ anio: 2026, mes: 1, limite: 101 })).toThrow();
    expect(() => buscar("consultar_resumen_horas").entrada.parse({ anio: 2026, mes: 1, pagina: 0 })).toThrow();
    expect(() => buscar("consultar_detalle_horas").entrada.parse({ empleadoId: 0, anio: 2026, mes: 1 })).toThrow();
    expect(() => buscar("consultar_legajo").entrada.parse({ empleadoId: 1.5 })).toThrow();
    expect(() => buscar("consultar_confirmacion_feriado").entrada.parse({ empleadoId: 7 })).toThrow();
  });
});
