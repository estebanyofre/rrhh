import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { CambioLineaPlanilla } from "@/application/liquidacion/EditarLineaPlanilla";
import type { ExportacionPlanilla, PlanillaVista } from "@/application/liquidacion/PlanillaVista";
import type { TransicionPlanilla } from "@/application/liquidacion/TransicionarPlanilla";
import type { FormaPagoLinea } from "@/domain/liquidacion/FormaPagoLinea";
import { regenerarLineas } from "@/domain/liquidacion/RegenerarLineas";
import { resumirGeneracion } from "@/domain/liquidacion/ResumenGeneracion";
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

export class DrizzleGeneracionPlanilla {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  consultar(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion"> | null = null) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ datos: PlanillaVista[] }>(sql`
        select private.consultar_planillas(${periodo}::bigint) as datos
      `);
      return fila?.datos ?? [];
    });
  }

  prepararPeriodo(actor: ContextoUsuario, anio: number, mes: number) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      const [fila] = await tx.execute<{ id: string }>(sql`
        select private.preparar_periodo_planilla(${anio}::integer, ${mes}::integer) as id
      `);
      return idDe<"PeriodoLiquidacion">(Number(fila?.id));
    });
  }

  formasPago(actor: ContextoUsuario, periodo: IdDe<"PeriodoLiquidacion">) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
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
        const lineas = regenerarLineas(anteriores, conForma).map(({ empleadoId, ajustes, linea }) => {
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
      const [fila] = await tx.execute<{ datos: ExportacionPlanilla | null }>(sql`
        select private.exportar_planilla(${periodo}::bigint) as datos
      `);
      return fila?.datos ?? null;
    });
  }
}

