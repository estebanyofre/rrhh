import { z } from "zod";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type {
  EmpleadoEnListado, FiltrosEmpleados, OpcionesListadoEmpleados,
} from "@/application/personal/ListarEmpleados";
import type {
  PropositoBusquedaEmpleado, ResultadoBusquedaEmpleados,
} from "@/application/personal/BuscarEmpleados";
import type { LegajoDetalle } from "@/application/personal/ConsultarLegajo";
import type { HorarioLegajoVista } from "@/application/personal/ConsultarHorario";
import type { OpcionesAltaEmpleado } from "@/application/personal/ConsultarOpcionesAlta";
import type { HorasAdicionalesVista } from "@/application/liquidacion/ConsultarHorasAdicionales";
import type {
  DetalleHorasEmpleado, ResumenHorasEmpleado, SerieJornadaNocturna,
} from "@/application/liquidacion/HorasTrabajadas";
import type { ConfirmacionFeriadoVista } from "@/application/liquidacion/CalendarioFeriados";
import { idDe, type EmpleadoId } from "@/domain/shared/Ids";
import type { RegistrarLecturaMcp } from "./registrarLecturaMcp";

/**
 * TK-89 · Herramientas MCP de solo lectura de personal/horario y de
 * horas/feriados, según la matriz del TK-85. La empresa la fija la conexión
 * (viene en el actor ya resuelto): ninguna entrada pide empresa.
 *
 * Cada herramienta delega en el caso de uso existente del contenedor, que
 * vuelve a exigir su permiso y su alcance (propio/unidad/empresa) antes de
 * leer; `autorizada` solo refleja ese mismo permiso para anunciar o no la
 * herramienta en esta petición. Las salidas son proyecciones mínimas: sin
 * DNI ni contacto, sin importes ni precios, sin archivos y sin IDs de empresa.
 *
 * Deuda de paginación: `listarEmpleados`, el resumen de horas, las horas
 * adicionales y las confirmaciones de un feriado traen hoy todos los
 * registros coincidentes en el caso de uso/SQL (sin LIMIT); acá se pagina
 * la respuesta en el transporte tras leerlos. La única búsqueda paginada en
 * base es `buscarEmpleadosParaSeleccion` (10 por página). Paginar en las
 * funciones `private.*` queda como deuda. El horario de un legajo también
 * trae todas sus vigencias, sin ventana posible en el caso de uso actual.
 * No se duplica `consultar_calendario_feriados`, que ya expone el servidor.
 */
export interface DependenciasPersonalHorasMcp {
  readonly listarEmpleados: (
    actor: ContextoUsuario, busqueda: string, filtros: FiltrosEmpleados,
  ) => Promise<readonly EmpleadoEnListado[]>;
  readonly filtrosEmpleados: (actor: ContextoUsuario) => Promise<OpcionesListadoEmpleados>;
  readonly opcionesAltaEmpleado: (actor: ContextoUsuario) => Promise<OpcionesAltaEmpleado | null>;
  readonly consultarLegajo: (
    actor: ContextoUsuario, id: EmpleadoId, historiaCompleta?: boolean,
  ) => Promise<LegajoDetalle | null>;
  readonly consultarHorario: (
    actor: ContextoUsuario, empleadoId: EmpleadoId,
  ) => Promise<HorarioLegajoVista | null>;
  readonly buscarEmpleadosParaSeleccion: (
    actor: ContextoUsuario, proposito: PropositoBusquedaEmpleado, busqueda: string, pagina?: number,
  ) => Promise<ResultadoBusquedaEmpleados>;
  readonly consultarResumenHoras: (
    actor: ContextoUsuario, anio: number, mes: number,
  ) => Promise<readonly ResumenHorasEmpleado[]>;
  readonly consultarDetalleHoras: (
    actor: ContextoUsuario, empleadoId: EmpleadoId, anio: number, mes: number,
  ) => Promise<DetalleHorasEmpleado | null>;
  readonly consultarHorasAdicionales: (
    actor: ContextoUsuario, empleadoId: EmpleadoId,
  ) => Promise<HorasAdicionalesVista | null>;
  readonly consultarConfirmacionFeriado: (
    actor: ContextoUsuario, empleadoId: EmpleadoId, calendarioId: number,
  ) => Promise<ConfirmacionFeriadoVista | null>;
  readonly consultarConfirmacionesFeriado: (
    actor: ContextoUsuario, calendarioId: number,
  ) => Promise<readonly ConfirmacionFeriadoVista[]>;
}

export const NOMBRE_HERRAMIENTA_BUSCAR_EMPLEADOS = "buscar_empleados";
export const NOMBRE_HERRAMIENTA_CONSULTAR_FILTROS_EMPLEADOS = "consultar_filtros_empleados";
export const NOMBRE_HERRAMIENTA_BUSCAR_EMPLEADOS_PARA_SELECCION = "buscar_empleados_para_seleccion";
export const NOMBRE_HERRAMIENTA_CONSULTAR_LEGAJO = "consultar_legajo";
export const NOMBRE_HERRAMIENTA_CONSULTAR_HORARIO = "consultar_horario";
export const NOMBRE_HERRAMIENTA_CONSULTAR_RESUMEN_HORAS = "consultar_resumen_horas";
export const NOMBRE_HERRAMIENTA_CONSULTAR_DETALLE_HORAS = "consultar_detalle_horas";
export const NOMBRE_HERRAMIENTA_CONSULTAR_HORAS_ADICIONALES = "consultar_horas_adicionales";
export const NOMBRE_HERRAMIENTA_CONSULTAR_CONFIRMACION_FERIADO = "consultar_confirmacion_feriado";
export const NOMBRE_HERRAMIENTA_CONSULTAR_CONFIRMACIONES_FERIADO = "consultar_confirmaciones_feriado";

/** Cota de transporte para los listados paginados en memoria (ver deuda arriba). */
export const LIMITE_LISTADO_POR_DEFECTO = 50;
export const LIMITE_LISTADO_MAXIMO = 100;

const idEntrada = z.number().int().positive();
const paginaEntrada = z.number().int().min(1).default(1);
const limiteEntrada = z.number().int().min(1).max(LIMITE_LISTADO_MAXIMO).default(LIMITE_LISTADO_POR_DEFECTO);
const anioEntrada = z.number().int().min(1).max(9999);
const mesEntrada = z.number().int().min(1).max(12);

function paginaDe<T>(elementos: readonly T[], pagina: number, limite: number) {
  const total = elementos.length;
  const desde = (pagina - 1) * limite;
  return {
    elementos: elementos.slice(desde, desde + limite),
    total,
    pagina,
    limite,
    paginas: Math.max(1, Math.ceil(total / limite)),
  };
}

function empleadoMinimo(empleado: EmpleadoEnListado) {
  return {
    id: empleado.id,
    legajo: empleado.legajo,
    nombres: empleado.nombres,
    apellido: empleado.apellido,
    unidad: empleado.unidad,
    categoria: empleado.categoria,
    fechaIngreso: empleado.fechaIngreso,
    fechaEgreso: empleado.fechaEgreso,
  };
}

function resumenMinimo(resumen: ResumenHorasEmpleado) {
  return {
    empleadoId: resumen.empleadoId,
    legajo: resumen.legajo,
    nombreCompleto: resumen.nombreCompleto,
    categoria: resumen.categoria,
    modalidad: resumen.modalidad,
    propuesta: resumen.propuesta ? {
      horasPagables: resumen.propuesta.horasPagables,
      horasAdicionales: resumen.propuesta.horasAdicionales,
      horasPropuestas: resumen.propuesta.horasPropuestas,
      esEstimacion: resumen.propuesta.esEstimacion,
      recargoHoras: resumen.propuesta.recargoHoras.map((recargo) => ({
        tipo: recargo.tipo,
        horas: recargo.horas,
        milesimas: recargo.milesimas,
      })),
    } : null,
    guardado: resumen.guardado ? {
      horas: resumen.guardado.horas,
      origen: resumen.guardado.origen,
    } : null,
    estado: resumen.estado,
    desfasado: resumen.desfasado,
    pagadaCongelada: resumen.pagadaCongelada,
    horasExtra: {
      estado: resumen.horasExtra.estado,
      motivo: resumen.horasExtra.motivo,
      criterio: resumen.horasExtra.criterio,
      umbralMinutos: resumen.horasExtra.umbralMinutos,
      minutosEfectivos: resumen.horasExtra.minutosEfectivos,
      minutosExtra: resumen.horasExtra.minutosExtra,
      horasExtra: resumen.horasExtra.horasExtra,
      detallePorRecargo: resumen.horasExtra.detallePorRecargo.map((detalle) => ({
        tipo: detalle.tipo,
        minutosExtra: detalle.minutosExtra,
        horasExtra: detalle.horasExtra,
        milesimas: detalle.milesimas,
      })),
      detallePorFecha: resumen.horasExtra.detallePorFecha.map((detalle) => ({
        fecha: detalle.fecha,
        minutosEfectivos: detalle.minutosEfectivos,
        minutosExtra: detalle.minutosExtra,
      })),
    },
  };
}

function serieMinima(serie: SerieJornadaNocturna | null) {
  if (!serie) return null;
  return {
    minutosTotales: serie.minutosTotales,
    minutosNocturnos: serie.minutosNocturnos,
    minutosDiurnos: serie.minutosDiurnos,
    horasNocturnas: serie.horasNocturnas,
    minutosMixtaEquivalentes: serie.minutosMixtaEquivalentes,
    cantidadJornadas: serie.cantidadJornadas,
    cantidadDiurnas: serie.cantidadDiurnas,
    cantidadMixtas: serie.cantidadMixtas,
    cantidadIntegramenteNocturnas: serie.cantidadIntegramenteNocturnas,
    cantidadQueExcedenLimiteIntegra: serie.cantidadQueExcedenLimiteIntegra,
    limiteIntegraMinutos: serie.limiteIntegraMinutos,
    limiteIntegraAplica: serie.limiteIntegraAplica,
    minutosAdicionalesSinTramo: serie.minutosAdicionalesSinTramo,
    detallePorFecha: serie.detallePorFecha.map((detalle) => ({
      fecha: detalle.fecha,
      minutosTotales: detalle.minutosTotales,
      minutosNocturnos: detalle.minutosNocturnos,
      minutosDiurnos: detalle.minutosDiurnos,
    })),
  };
}

function confirmacionMinima(confirmacion: ConfirmacionFeriadoVista) {
  return {
    empleadoId: Number(confirmacion.empleadoId),
    calendarioId: confirmacion.calendarioId,
    fecha: confirmacion.fecha,
    tipo: confirmacion.tipo,
    nombre: confirmacion.nombre,
    estado: confirmacion.estado,
    tramos: confirmacion.tramos.map((tramo) => ({ desde: tramo.desde, hasta: tramo.hasta })),
    minutosEfectivos: confirmacion.minutosEfectivos,
  };
}

export function registrarLecturasPersonalHorasMcp(
  registrar: RegistrarLecturaMcp,
  dependencias: DependenciasPersonalHorasMcp,
): void {
  registrar({
    nombre: NOMBRE_HERRAMIENTA_BUSCAR_EMPLEADOS,
    titulo: "Buscar empleados",
    descripcion:
      "Busca empleados de la empresa de la conexión MCP por texto, unidad, categoría y estado " +
      `(activo o baja), con página y límite entre 1 y ${LIMITE_LISTADO_MAXIMO}. Devuelve legajo, ` +
      "nombre, unidad, categoría y fechas de ingreso y egreso; nunca el DNI. El alcance es el " +
      "habitual del actor (propio o por unidad). Requiere el permiso personal:leer.",
    entrada: z.object({
      busqueda: z.string().default("").describe("Texto de búsqueda por nombre, apellido o legajo."),
      unidadId: idEntrada.optional().describe("ID numérico de la unidad de negocio."),
      categoriaId: idEntrada.optional().describe("ID numérico de la categoría."),
      estado: z.enum(["activo", "baja"]).optional().describe("Estado del legajo."),
      pagina: paginaEntrada.describe("Página de resultados (desde 1)."),
      limite: limiteEntrada.describe(`Cantidad máxima por página (hasta ${LIMITE_LISTADO_MAXIMO}).`),
    }),
    autorizada: (actor) => actor.permisos.has("personal:leer"),
    ejecutar: async (actor, entrada) => {
      const filtros: FiltrosEmpleados = {
        ...(entrada.unidadId !== undefined ? { unidadId: String(entrada.unidadId) } : {}),
        ...(entrada.categoriaId !== undefined ? { categoriaId: String(entrada.categoriaId) } : {}),
        ...(entrada.estado !== undefined ? { estado: entrada.estado } : {}),
      };
      const encontrados = await dependencias.listarEmpleados(actor, entrada.busqueda, filtros);
      const pagina = paginaDe(encontrados, entrada.pagina, entrada.limite);
      return {
        empleados: pagina.elementos.map(empleadoMinimo),
        total: pagina.total,
        pagina: pagina.pagina,
        limite: pagina.limite,
        paginas: pagina.paginas,
      };
    },
  });

  registrar({
    nombre: NOMBRE_HERRAMIENTA_CONSULTAR_FILTROS_EMPLEADOS,
    titulo: "Consultar filtros de empleados",
    descripcion:
      "Devuelve las unidades y categorías visibles para el actor en la empresa de la conexión " +
      "MCP, para usar como filtros de la búsqueda de empleados (solo ID y nombre de cada " +
      "referencia). Requiere el permiso personal:leer.",
    entrada: z.object({}),
    autorizada: (actor) => actor.permisos.has("personal:leer"),
    ejecutar: async (actor) => {
      const filtros = await dependencias.filtrosEmpleados(actor);
      return {
        unidades: filtros.unidades.map((unidad) => ({ id: unidad.id, nombre: unidad.nombre })),
        categorias: filtros.categorias.map((categoria) => ({ id: categoria.id, nombre: categoria.nombre })),
      };
    },
  });

  registrar({
    nombre: "consultar_opciones_alta",
    titulo: "Consultar opciones de alta",
    descripcion:
      "Devuelve unidades, categorías y formas de pago de la empresa de la conexión MCP " +
      "para elegir referencias válidas al dar de alta un empleado. Nunca incluye la empresa. " +
      "Requiere el permiso personal:escribir.",
    entrada: z.object({}),
    autorizada: (actor) => actor.permisos.has("personal:escribir"),
    ejecutar: async (actor) => {
      const opciones = await dependencias.opcionesAltaEmpleado(actor);
      if (!opciones) return { encontrado: false };
      const referencia = (opcion: { readonly id: string; readonly nombre: string }) => ({
        id: Number(opcion.id), nombre: opcion.nombre,
      });
      return {
        encontrado: true,
        unidades: opciones.unidades.map(referencia),
        categorias: opciones.categorias.map(referencia),
        formasPago: opciones.formasPago.map(referencia),
      };
    },
  });

  registrar({
    nombre: NOMBRE_HERRAMIENTA_BUSCAR_EMPLEADOS_PARA_SELECCION,
    titulo: "Buscar empleados para seleccionar",
    descripcion:
      "Busca empleados elegibles para un formulario (faltas, sanciones, horas o vacaciones) " +
      "por texto, paginado en base a 10 por página; devuelve ID y nombre de cada legajo. " +
      "El propósito de invitación no se expone. El caso de uso vuelve a exigir el permiso " +
      "del propósito elegido antes de leer.",
    entrada: z.object({
      proposito: z.enum(["faltas", "sanciones", "horas", "vacaciones"])
        .describe("Formulario para el que se elige el empleado."),
      busqueda: z.string().default("").describe("Texto de búsqueda por nombre, apellido o legajo."),
      pagina: paginaEntrada.describe("Página de resultados (desde 1)."),
    }),
    // Mismo mapa de permisos por propósito que el caso de uso, sin invitación:
    // el actor solo ve la herramienta si puede ejercer al menos un propósito.
    autorizada: (actor) => actor.permisos.has("faltas:registrar")
      || actor.permisos.has("sanciones:registrar")
      || actor.permisos.has("horas:cargar")
      || actor.permisos.has("vacaciones:solicitar")
      || actor.permisos.has("vacaciones:aprobar"),
    ejecutar: async (actor, entrada) => {
      const resultado = await dependencias.buscarEmpleadosParaSeleccion(
        actor, entrada.proposito, entrada.busqueda, entrada.pagina,
      );
      return {
        resultados: resultado.resultados.map((empleado) => ({
          id: empleado.id,
          legajo: empleado.legajo,
          apellido: empleado.apellido,
          nombres: empleado.nombres,
        })),
        total: resultado.total,
        pagina: resultado.pagina,
        paginas: resultado.paginas,
      };
    },
  });

  registrar({
    nombre: NOMBRE_HERRAMIENTA_CONSULTAR_LEGAJO,
    titulo: "Consultar legajo",
    descripcion:
      "Consulta un legajo de la empresa de la conexión MCP por su ID: datos de identificación " +
      "laboral, unidad y categoría actuales, fechas y la historia reciente de asignaciones. " +
      "Nunca devuelve DNI ni teléfono. Un legajo inexistente o fuera del alcance del actor " +
      "devuelve encontrado=false. Requiere el permiso personal:leer.",
    entrada: z.object({
      empleadoId: idEntrada.describe("ID numérico del empleado."),
    }),
    autorizada: (actor) => actor.permisos.has("personal:leer"),
    ejecutar: async (actor, entrada) => {
      // Sin historiaCompleta: la historia reciente ya viene limitada por la SQL legajo.
      const legajo = await dependencias.consultarLegajo(actor, idDe<"Empleado">(entrada.empleadoId));
      if (!legajo) return { encontrado: false };
      return {
        encontrado: true,
        empleado: {
          ...empleadoMinimo(legajo),
          historia: legajo.historia.map((evento) => ({
            id: evento.id,
            tipo: evento.tipo,
            nombre: evento.nombre,
            desde: evento.desde,
            hasta: evento.hasta,
          })),
        },
      };
    },
  });

  registrar({
    nombre: NOMBRE_HERRAMIENTA_CONSULTAR_HORARIO,
    titulo: "Consultar horario del legajo",
    descripcion:
      "Consulta las vigencias de horario de un legajo de la empresa de la conexión MCP: " +
      "reglas semanales y mensuales y excepciones por fecha (fechas en ISO YYYY-MM-DD y " +
      "tramos en minutos). Un legajo inexistente o fuera del alcance devuelve " +
      "encontrado=false; uno sin horario configurado devuelve vigencias vacías. Requiere " +
      "el permiso personal:leer.",
    entrada: z.object({
      empleadoId: idEntrada.describe("ID numérico del empleado."),
    }),
    autorizada: (actor) => actor.permisos.has("personal:leer"),
    ejecutar: async (actor, entrada) => {
      const horario = await dependencias.consultarHorario(actor, idDe<"Empleado">(entrada.empleadoId));
      if (!horario) return { encontrado: false };
      return {
        encontrado: true,
        horario: {
          empleadoId: Number(horario.empleadoId),
          legajo: horario.legajo,
          nombreCompleto: horario.nombreCompleto,
          vigencias: horario.vigencias.map((vigencia) => ({
            id: vigencia.id,
            vigenteDesde: vigencia.vigenteDesde,
            vigenteHasta: vigencia.vigenteHasta,
            semanasCiclo: vigencia.semanasCiclo,
            reglasSemanales: vigencia.reglasSemanales.map((regla) => ({
              diaSemana: regla.diaSemana,
              semanaCiclo: regla.semanaCiclo,
              tramos: regla.tramos.map((tramo) => ({ desde: tramo.desde, hasta: tramo.hasta })),
            })),
            reglasMensuales: vigencia.reglasMensuales.map((regla) => ({
              diaSemana: regla.diaSemana,
              ocurrencia: regla.ocurrencia,
              tramos: regla.tramos.map((tramo) => ({ desde: tramo.desde, hasta: tramo.hasta })),
            })),
            excepciones: vigencia.excepciones.map((excepcion) => ({
              fecha: excepcion.fecha,
              sinJornada: excepcion.sinJornada,
              tramos: excepcion.tramos.map((tramo) => ({ desde: tramo.desde, hasta: tramo.hasta })),
            })),
          })),
        },
      };
    },
  });

  registrar({
    nombre: NOMBRE_HERRAMIENTA_CONSULTAR_RESUMEN_HORAS,
    titulo: "Consultar resumen de horas del período",
    descripcion:
      "Consulta el resumen de horas de un mes (año y mes) para los legajos en el alcance del " +
      "actor en la empresa de la conexión MCP, paginado. Devuelve horas propuestas, horas " +
      "guardadas y extra por fecha y por recargo, sin importe ni precio alguno. Requiere el " +
      "permiso horas:cargar.",
    entrada: z.object({
      anio: anioEntrada.describe("Año del período."),
      mes: mesEntrada.describe("Mes del período (1 a 12)."),
      pagina: paginaEntrada.describe("Página de resultados (desde 1)."),
      limite: limiteEntrada.describe(`Cantidad máxima por página (hasta ${LIMITE_LISTADO_MAXIMO}).`),
    }),
    autorizada: (actor) => actor.permisos.has("horas:cargar"),
    ejecutar: async (actor, entrada) => {
      const resumenes = await dependencias.consultarResumenHoras(actor, entrada.anio, entrada.mes);
      const pagina = paginaDe(resumenes, entrada.pagina, entrada.limite);
      return {
        anio: entrada.anio,
        mes: entrada.mes,
        resumenes: pagina.elementos.map(resumenMinimo),
        total: pagina.total,
        pagina: pagina.pagina,
        limite: pagina.limite,
        paginas: pagina.paginas,
      };
    },
  });

  registrar({
    nombre: NOMBRE_HERRAMIENTA_CONSULTAR_DETALLE_HORAS,
    titulo: "Consultar detalle de horas del legajo",
    descripcion:
      "Consulta el detalle de horas de un legajo en un mes (año y mes) de la empresa de la " +
      "conexión MCP: resumen sin importes, horas por fecha del mes y la clasificación " +
      "nocturna estimada (totales y detalle por fecha). Un legajo fuera del período o del " +
      "alcance devuelve encontrado=false. Requiere el permiso horas:cargar.",
    entrada: z.object({
      empleadoId: idEntrada.describe("ID numérico del empleado."),
      anio: anioEntrada.describe("Año del período."),
      mes: mesEntrada.describe("Mes del período (1 a 12)."),
    }),
    autorizada: (actor) => actor.permisos.has("horas:cargar"),
    ejecutar: async (actor, entrada) => {
      const detalle = await dependencias.consultarDetalleHoras(
        actor, idDe<"Empleado">(entrada.empleadoId), entrada.anio, entrada.mes,
      );
      if (!detalle) return { encontrado: false };
      return {
        encontrado: true,
        detalle: {
          ...resumenMinimo(detalle),
          fechas: detalle.fechas.map((fecha) => ({
            fecha: fecha.fecha,
            programados: fecha.programados,
            pagables: fecha.pagables,
            enVacaciones: fecha.enVacaciones,
            esFeriado: fecha.esFeriado,
            adicionales: fecha.adicionales,
            propuesta: fecha.propuesta,
            minutosExtra: fecha.minutosExtra,
            minutosNocturnosEfectivos: fecha.minutosNocturnosEfectivos,
            tipoJornadaNocturnaEfectiva: fecha.tipoJornadaNocturnaEfectiva,
          })),
          jornadaNocturna: {
            estado: detalle.jornadaNocturna.estado,
            esEstimacion: detalle.jornadaNocturna.esEstimacion,
            programada: serieMinima(detalle.jornadaNocturna.programada),
            efectiva: serieMinima(detalle.jornadaNocturna.efectiva),
            franjasAplicadas: detalle.jornadaNocturna.franjasAplicadas.map((franja) => ({
              desdeMinutos: franja.desdeMinutos,
              hastaMinutos: franja.hastaMinutos,
              origen: franja.origen,
              primeraFecha: franja.primeraFecha,
              ultimaFecha: franja.ultimaFecha,
            })),
            feriadosNacionales: detalle.jornadaNocturna.feriadosNacionales.map((feriado) => ({
              fecha: feriado.fecha,
              nombre: feriado.nombre,
              confirmacion: feriado.confirmacion,
            })),
          },
        },
      };
    },
  });

  registrar({
    nombre: NOMBRE_HERRAMIENTA_CONSULTAR_HORAS_ADICIONALES,
    titulo: "Consultar horas adicionales del legajo",
    descripcion:
      "Consulta las horas adicionales cargadas de un legajo de la empresa de la conexión MCP, " +
      "paginadas y en orden de fecha descendente (fecha en ISO YYYY-MM-DD; minutos o tramo " +
      "horario en minutos). Un legajo inexistente o fuera del alcance " +
      "devuelve encontrado=false. Requiere el permiso horas:cargar.",
    entrada: z.object({
      empleadoId: idEntrada.describe("ID numérico del empleado."),
      pagina: paginaEntrada.describe("Página de resultados (desde 1)."),
      limite: limiteEntrada.describe(`Cantidad máxima por página (hasta ${LIMITE_LISTADO_MAXIMO}).`),
    }),
    autorizada: (actor) => actor.permisos.has("horas:cargar"),
    ejecutar: async (actor, entrada) => {
      const vista = await dependencias.consultarHorasAdicionales(
        actor, idDe<"Empleado">(entrada.empleadoId),
      );
      if (!vista) return { encontrado: false };
      const pagina = paginaDe(vista.cargas, entrada.pagina, entrada.limite);
      return {
        encontrado: true,
        empleadoId: Number(vista.empleadoId),
        legajo: vista.legajo,
        nombreCompleto: vista.nombreCompleto,
        cargas: pagina.elementos.map((carga) => ({
          id: carga.id,
          fecha: carga.fecha,
          modo: carga.modo,
          minutos: carga.minutos,
          tramo: carga.tramo ? { desde: carga.tramo.desde, hasta: carga.tramo.hasta } : null,
        })),
        total: pagina.total,
        pagina: pagina.pagina,
        limite: pagina.limite,
        paginas: pagina.paginas,
      };
    },
  });

  registrar({
    nombre: NOMBRE_HERRAMIENTA_CONSULTAR_CONFIRMACION_FERIADO,
    titulo: "Consultar confirmación de trabajo en feriado",
    descripcion:
      "Consulta la confirmación de trabajo de un empleado en un día del calendario de la " +
      "empresa de la conexión MCP (por ID de empleado y de día): fecha en ISO YYYY-MM-DD, " +
      "estado, tramos trabajados en minutos y minutos efectivos. Sin confirmación guardada " +
      "devuelve encontrado=false. Requiere el permiso feriados:administrar.",
    entrada: z.object({
      empleadoId: idEntrada.describe("ID numérico del empleado."),
      calendarioId: idEntrada.describe("ID numérico del día del calendario."),
    }),
    autorizada: (actor) => actor.permisos.has("feriados:administrar"),
    ejecutar: async (actor, entrada) => {
      const confirmacion = await dependencias.consultarConfirmacionFeriado(
        actor, idDe<"Empleado">(entrada.empleadoId), entrada.calendarioId,
      );
      if (!confirmacion) return { encontrado: false };
      return { encontrado: true, confirmacion: confirmacionMinima(confirmacion) };
    },
  });

  registrar({
    nombre: NOMBRE_HERRAMIENTA_CONSULTAR_CONFIRMACIONES_FERIADO,
    titulo: "Consultar confirmaciones de un feriado",
    descripcion:
      "Lista las confirmaciones de trabajo guardadas de un día del calendario de la empresa " +
      "de la conexión MCP (por ID de día), paginadas: empleado, fecha en ISO YYYY-MM-DD, " +
      "estado, tramos en minutos y minutos efectivos de cada una. Requiere el permiso " +
      "feriados:administrar.",
    entrada: z.object({
      calendarioId: idEntrada.describe("ID numérico del día del calendario."),
      pagina: paginaEntrada.describe("Página de resultados (desde 1)."),
      limite: limiteEntrada.describe(`Cantidad máxima por página (hasta ${LIMITE_LISTADO_MAXIMO}).`),
    }),
    autorizada: (actor) => actor.permisos.has("feriados:administrar"),
    ejecutar: async (actor, entrada) => {
      const confirmaciones = await dependencias.consultarConfirmacionesFeriado(actor, entrada.calendarioId);
      const pagina = paginaDe(confirmaciones, entrada.pagina, entrada.limite);
      return {
        calendarioId: entrada.calendarioId,
        confirmaciones: pagina.elementos.map(confirmacionMinima),
        total: pagina.total,
        pagina: pagina.pagina,
        limite: pagina.limite,
        paginas: pagina.paginas,
      };
    },
  });
}
