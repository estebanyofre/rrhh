import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { CambioLineaPlanilla } from "@/application/liquidacion/EditarLineaPlanilla";
import type { ExportacionPlanilla, PlanillaVista } from "@/application/liquidacion/PlanillaVista";
import type { TransicionPlanilla } from "@/application/liquidacion/TransicionarPlanilla";
import type { FormaPagoLinea } from "@/domain/liquidacion/FormaPagoLinea";
import { regenerarLineas } from "@/domain/liquidacion/RegenerarLineas";
import { resumirGeneracion } from "@/domain/liquidacion/ResumenGeneracion";
import {
  calcularPresentismo, decisionConservada, type PropuestaPresentismo,
} from "@/domain/liquidacion/Presentismo";
import { calcularJornadasProgramadas } from "@/domain/personal/JornadasProgramadas";
import type { VigenciaHorario } from "@/domain/personal/Horario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type EmpleadoId, type IdDe } from "@/domain/shared/Ids";

type DatosEmpleado = Parameters<typeof regenerarLineas>[1][number]["datos"];
interface EmpleadoLiquidable {
  empleadoId: number;
  legajo: string;
  nombre: string;
  cuitCuil: string | null;
  cbu: string | null;
  aliasBancario: string | null;
  unidadId: number | null;
  unidadNombre: string | null;
  categoriaNombre: string | null;
  diasActividad: number;
  diasPeriodo: number;
  datos: Omit<DatosEmpleado, "conceptos"> & {
    conceptos: readonly (DatosEmpleado["conceptos"][number] & {
      conceptoId: number;
      valorId: number;
      nombre: string;
      orden: number;
    })[];
  };
  /** M4.2: configuración vigente de presentismo para la categoría (UC-45). */
  presentismo: {
    forma: string; base: string; tasa: number | null;
    montoCentavos: number | null; vigenteDesde: string;
  } | null;
  presentismoFaltas: readonly {
    fechaDesde: string; fechaHasta: string; estadoJustificacion: string;
  }[];
  presentismoPrevio: {
    estado: string; importeCentavos: number; forma: string; base: string;
    tasa: number | null; montoCentavos: number | null; vigenciaUsada: string;
    faltasInjustificadas: number; faltasJustificadas: number;
    diasProgramados: number; diasTrabajados: number; avisado: boolean;
  } | null;
  horarios: readonly VigenciaHorario[];
}

interface DatosGeneracion {
  planillaId: number;
  empleados: EmpleadoLiquidable[];
  anteriores: Parameters<typeof regenerarLineas>[0];
}

const dinero = (centavos: number | null | undefined) => centavos == null ? null : (centavos / 100).toFixed(2);

interface FormasPlanilla {
  activas: (FormaPagoLinea & { nombre: string })[];
  lineas: { empleadoId: number; elegida: FormaPagoLinea | null }[];
}

type PropuestaConDecision = PropuestaPresentismo & {
  readonly estado: "PENDIENTE" | "APLICADO" | "DESCARTADO";
  readonly avisado: boolean;
};

/** Fechas ISO inclusivas entre dos extremos (para el fallback sin horario). */
function fechasEntre(desde: string, hasta: string): string[] {
  const fechas: string[] = [];
  const fin = Date.parse(`${hasta}T00:00:00Z`);
  for (let dia = Date.parse(`${desde}T00:00:00Z`); dia <= fin; dia += 86_400_000) {
    fechas.push(new Date(dia).toISOString().slice(0, 10));
  }
  return fechas;
}

/** M4.2 · RN-LIQ-40: días programados desde el horario (M2.1); sin horario, los de actividad. */
function fechasProgramadas(empleado: EmpleadoLiquidable): ReadonlySet<string> {
  const { datos } = empleado;
  if ((empleado.horarios ?? []).length > 0) {
    return new Set(calcularJornadasProgramadas({
      horarios: empleado.horarios,
      fechaIngreso: datos.ingreso, fechaEgreso: datos.egreso,
      desde: datos.periodoDesde, hasta: datos.periodoHasta,
    }).filter((jornada) => jornada.minutos > 0).map((jornada) => jornada.fecha));
  }
  const desde = datos.ingreso > datos.periodoDesde ? datos.ingreso : datos.periodoDesde;
  const hastaCrudo = datos.egreso !== null && datos.egreso < datos.periodoHasta ? datos.egreso : datos.periodoHasta;
  return new Set(fechasEntre(desde, hastaCrudo));
}

/** RN-LIQ-40: injustificadas = sin justificar o rechazadas; el resto prorratea. */
function conteoFaltasPresentismo(
  empleado: EmpleadoLiquidable, programadas: ReadonlySet<string>,
): { injustificadas: number; otras: number } {
  const injustificadas = new Set<string>();
  const otras = new Set<string>();
  for (const falta of empleado.presentismoFaltas ?? []) {
    const estado = falta.estadoJustificacion;
    const destino = estado === "SIN_JUSTIFICAR" || estado === "RECHAZADA"
      ? injustificadas
      : estado === "JUSTIFICADA" || estado === "PENDIENTE_REVISION" ? otras : null;
    if (!destino) continue;
    for (const fecha of fechasEntre(falta.fechaDesde, falta.fechaHasta)) {
      if (programadas.has(fecha)) destino.add(fecha);
    }
  }
  for (const fecha of injustificadas) otras.delete(fecha);
  return { injustificadas: injustificadas.size, otras: otras.size };
}

export class DrizzleGeneracionPlanilla {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  consultar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion"> | null = null) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: PlanillaVista[] }>(sql`
        select private.consultar_planillas(${periodo}::bigint) as datos
      `);
      return fila?.datos ?? [];
    });
  }

  prepararPeriodo(actor: ContextoUsuario, anio: number, mes: number) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ id: string }>(sql`
        select private.preparar_periodo_planilla(${anio}::integer, ${mes}::integer) as id
      `);
      return idDe<"PeriodoLiquidacion">(Number(fila?.id));
    });
  }

  formasPago(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: FormasPlanilla | null }>(sql`select private.formas_pago_planilla(${periodo}::bigint) as datos`);
      return fila?.datos?.activas ?? [];
    });
  }

  generar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, cambio?: CambioLineaPlanilla) {
    return this.recalcular(actor, periodo, cambio?.empleadoId ?? null, cambio);
  }

  regenerarPorFalta(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, empleado: EmpleadoId) {
    return this.recalcular(actor, periodo, empleado);
  }

  private async recalcular(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, empleado: EmpleadoId | null, cambio?: CambioLineaPlanilla) {
    try {
      return await this.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
        await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
        const [fila] = await tx.execute<{ datos: DatosGeneracion }>(sql`
          select private.datos_generacion_planilla(${periodo}::bigint, ${empleado}::bigint) as datos
        `);
        if (!fila) throw new Error("No se obtuvieron los datos de la planilla.");

        const { planillaId, empleados } = fila.datos;
        const elegidas = new Map(empleados.map((fila) => [fila.empleadoId, fila.datos.formaPagoElegida]));
        if (cambio) {
          const [formas] = await tx.execute<{ datos: FormasPlanilla }>(sql`
            select private.formas_pago_planilla(${periodo}::bigint) as datos
          `);
          if (!formas?.datos.lineas.some((linea) => linea.empleadoId === cambio.empleadoId) || empleados.length === 0) {
            throw new DomainError("LIQ-LINEA-NO-ENCONTRADA");
          }
          if (cambio.tipo === "FORMA_PAGO") {
            const forma = formas.datos.activas.find((opcion) => opcion.id === cambio.formaPagoId);
            if (!forma) throw new DomainError("LIQ-FORMA-PAGO-INVALIDA");
            elegidas.set(cambio.empleadoId, forma);
          }
        }
        let anteriores = fila.datos.anteriores;
        if (cambio?.tipo === "AJUSTE") {
          const previos = anteriores.find((linea) => linea.empleadoId === cambio.empleadoId)?.ajustes ?? [];
          anteriores = [...anteriores.filter((linea) => linea.empleadoId !== cambio.empleadoId), {
            empleadoId: cambio.empleadoId,
            ajustes: [...previos, { descripcion: cambio.descripcion, importeCentavos: cambio.centavos }],
          }];
        }
        const porEmpleado = new Map(empleados.map((empleado) => [empleado.empleadoId, empleado]));
        const conForma = empleados.map((empleado) => ({
          ...empleado, datos: { ...empleado.datos, formaPagoElegida: elegidas.get(empleado.empleadoId) ?? null },
        }));
        // M4.2 · UC-46 (RN-LIQ-39 a 41): primero el cálculo sin presentismo;
        // la propuesta se deriva de ese bruto y de las faltas sobre las
        // jornadas programadas; una decisión previa se conserva salvo que
        // cambien la regla o el importe (vuelve a pendiente con aviso).
        const preliminares = regenerarLineas(anteriores, conForma);
        const preliminarPorEmpleado = new Map(preliminares.map((resultado) => [resultado.empleadoId, resultado]));
        const propuestas = new Map<number, PropuestaConDecision>();
        for (const empleado of conForma) {
          if (!empleado.presentismo) continue;
          const calculoPreliminar = preliminarPorEmpleado.get(empleado.empleadoId)?.linea.calculo ?? null;
          const programadas = fechasProgramadas(empleado);
          const propuesta = calcularPresentismo({
            configuracion: {
              categoriaId: empleado.datos.categorias[0]?.categoriaId ?? 0,
              forma: empleado.presentismo.forma === "FIJO" ? "FIJO" : "PORCENTAJE",
              base: empleado.presentismo.base === "BRUTO_SIN_FALTAS" ? "BRUTO_SIN_FALTAS" : "SALARIO_BASICO",
              tasa: empleado.presentismo.tasa,
              montoCentavos: empleado.presentismo.montoCentavos,
              vigenteDesde: empleado.presentismo.vigenteDesde,
            },
            faltas: conteoFaltasPresentismo(empleado, programadas),
            diasProgramados: programadas.size,
            salarioBasicoCentavos: calculoPreliminar?.remuneracionBrutaBasica ?? 0,
            brutoSinFaltasCentavos: calculoPreliminar?.remuneracionBruta ?? 0,
          });
          const previa = empleado.presentismoPrevio;
          const decision = previa
            ? decisionConservada(previa, propuesta)
            : { estado: "PENDIENTE" as const, avisado: false };
          propuestas.set(empleado.empleadoId, { ...propuesta, ...decision });
        }
        const resultados = new Map(preliminares.map((resultado) => [resultado.empleadoId, resultado]));
        const aplicados = conForma.filter((empleado) => {
          const propuesta = propuestas.get(empleado.empleadoId);
          return propuesta?.estado === "APLICADO" && propuesta.importeCentavos > 0;
        });
        if (aplicados.length > 0) {
          // El aplicado entra al final de la etapa bruto, como bonificación
          // fija: no altera las bases de los demás conceptos ni se duplica
          // al recalcular (el detalle lleva su regla congelada).
          const conPresentismo = aplicados.map((empleado) => {
            const propuesta = propuestas.get(empleado.empleadoId)!;
            return {
              ...empleado,
              datos: {
                ...empleado.datos,
                conceptos: [...empleado.datos.conceptos, {
                  codigo: "__PRESENTISMO__", tipo: "BONIFICACION" as const, tasa: 0,
                  desde: propuesta.vigenciaUsada, hasta: null,
                  etapa: "BRUTO" as const, base: propuesta.base, forma: "FIJO" as const,
                  montoCentavos: propuesta.importeCentavos, ordenAplicacion: 32767,
                  conceptoId: 0, valorId: 0, nombre: "Presentismo", orden: 32767,
                }],
              },
            };
          });
          for (const resultado of regenerarLineas(anteriores, conPresentismo)) {
            resultados.set(resultado.empleadoId, resultado);
          }
        }
        const resultadosFinales = conForma.flatMap((empleado) => {
          const resultado = resultados.get(empleado.empleadoId);
          return resultado ? [resultado] : [];
        });
        const lineas = resultadosFinales.map(({ empleadoId, ajustes, linea }) => {
          const empleado = porEmpleado.get(empleadoId);
          if (!empleado || empleado.unidadId === null) throw new DomainError("EMP-SIN-UNIDAD");
          const { calculo, datosCongelados, alertas, formaPago, seleccion } = linea;
          const tasas = new Map(empleado.datos.conceptos
            .filter((tasa) => tasa.desde <= seleccion.primerDiaTrabajado &&
              (tasa.hasta === null || tasa.hasta >= seleccion.primerDiaTrabajado))
            .map((tasa) => [tasa.codigo, tasa]));
          const detallesCalculados = (calculo?.detalles ?? []).filter((detalle) => detalle.importe > 0)
            .map((detalle) => {
              const tasa = tasas.get(detalle.codigo);
              if (!tasa) throw new Error("No se encontró la vigencia del concepto calculado.");
              return {
                concepto_id: tasa.conceptoId, concepto_valor_id: tasa.valorId, tipo: detalle.tipo,
                descripcion: tasa.nombre, base: dinero(detalle.base), tasa: (detalle.tasa / 1000).toFixed(3),
                importe: dinero(detalle.importe), orden: tasa.orden,
              };
            });
          // M4.1 · RN-LIQ-37: la línea congela etapa, base, forma y vigencia.
          const detallesEtapaCalculados = (calculo?.detallesEtapa ?? []).filter((detalle) => detalle.importe > 0)
            .map((detalle) => {
              if (detalle.codigo === "__PRESENTISMO__") {
                const propuesta = propuestas.get(empleadoId);
                return {
                  concepto_id: null, concepto_valor_id: null, tipo: detalle.tipo,
                  descripcion: "Presentismo", base: dinero(detalle.baseImporte), tasa: null,
                  importe: dinero(detalle.importe), orden: detalle.orden,
                  etapa: detalle.etapa, regla_base: propuesta?.base ?? detalle.base,
                  forma: detalle.forma, vigencia_usada: propuesta!.vigenciaUsada,
                };
              }
              const tasa = tasas.get(detalle.codigo);
              if (!tasa) throw new Error("No se encontró la vigencia del concepto calculado.");
              return {
                concepto_id: tasa.conceptoId, concepto_valor_id: tasa.valorId, tipo: detalle.tipo,
                descripcion: tasa.nombre, base: dinero(detalle.baseImporte),
                tasa: detalle.forma === "PORCENTAJE" ? (detalle.tasa / 1000).toFixed(3) : null,
                importe: dinero(detalle.importe), orden: detalle.orden,
                etapa: detalle.etapa, regla_base: detalle.base, forma: detalle.forma,
                vigencia_usada: tasa.desde,
              };
            });
          return {
            empleado_id: empleadoId, legajo: empleado.legajo, nombre_completo: empleado.nombre,
            cuit_cuil: empleado.cuitCuil,
            cbu: empleado.cbu, alias_bancario: empleado.aliasBancario,
            unidad_negocio_id: empleado.unidadId, unidad_negocio_nombre: empleado.unidadNombre,
            categoria_id: datosCongelados?.categoriaId, categoria_nombre: empleado.categoriaNombre,
            modalidad: datosCongelados?.modalidad, categoria_precio_id: datosCongelados?.precioId,
            importe_unitario: dinero(datosCongelados?.importeCentavos),
            forma_pago_id: formaPago.id, forma_pago_elegida: Boolean(elegidas.get(empleadoId)),
            porcentaje_rd: dinero(formaPago.porcentajeRd),
            porcentaje_mt: dinero(formaPago.porcentajeMt), dias_periodo: empleado.diasPeriodo,
            dias_con_actividad: empleado.diasActividad, dias_falta: empleado.datos.diasFalta,
            horas: dinero(empleado.datos.centesimasHoras),
            remuneracion_bruta: dinero(calculo?.remuneracionBruta), descuento_faltas: dinero(calculo?.descuentoFaltas),
            base_calculo: dinero(calculo?.baseCalculo), base_relacion_dependencia: dinero(calculo?.parteRd),
            base_monotributo: dinero(calculo?.parteMonotributo), total_aportes: dinero(calculo?.totalAportes),
            total_contribuciones: dinero(calculo?.totalContribuciones),
            total_ajustes: dinero(calculo?.totalAjustes ?? ajustes.reduce((total, ajuste) => total + ajuste.importeCentavos, 0)),
            neto_relacion_dependencia: dinero(calculo?.netoRd), monto_monotributo: dinero(calculo?.parteMonotributo),
            neto_pagar: dinero(calculo?.netoPagar), costo_laboral: dinero(calculo?.costoLaboral),
            estado: alertas.estado, alertas: [...alertas.bloqueos, ...alertas.advertencias],
            detalles: [...detallesCalculados, ...detallesEtapaCalculados, ...ajustes.map((ajuste, orden) => ({
              tipo: ajuste.importeCentavos < 0 ? "DESCUENTO" : "BONIFICACION",
              descripcion: ajuste.descripcion, importe: dinero(Math.abs(ajuste.importeCentavos)), orden,
            }))],
            presentismo: propuestas.has(empleadoId) ? propuestas.get(empleadoId) : null,
          };
        });
        await tx.execute(sql`select private.guardar_generacion_planilla(
          ${periodo}::bigint, ${JSON.stringify(lineas)}::jsonb, ${empleado}::bigint
        )`);
        return { planillaId: idDe<"Planilla">(planillaId), ...resumirGeneracion(lineas) };
      });
    } catch (error) {
      const causa = error instanceof Error ? error.cause : undefined;
      if (causa instanceof Error && /^(AUT|LIQ)-[A-Z-]+$/.test(causa.message)) {
        throw new DomainError(causa.message);
      }
      throw error;
    }
  }

  async transicionar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, accion: TransicionPlanilla, motivo?: string) {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.transicionar_planilla(${periodo}::bigint, ${accion}, ${motivo ?? null}) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la transición.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  async confirmarPago(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">, fecha: string) {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ error: string | null }>(sql`
        select private.confirmar_pago_planilla(${periodo}::bigint, ${fecha}::date) as error
      `);
      if (!fila) throw new Error("No se obtuvo el resultado de la confirmación de pago.");
      if (fila.error) throw new DomainError(fila.error);
    });
  }

  exportar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      const [fila] = await tx.execute<{ datos: ExportacionPlanilla | null }>(sql`
        select private.exportar_planilla(${periodo}::bigint) as datos
      `);
      return fila?.datos ?? null;
    });
  }
}

