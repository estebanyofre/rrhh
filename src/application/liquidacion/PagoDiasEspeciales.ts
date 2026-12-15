import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpresaId } from "@/domain/shared/Ids";
import {
  validarDiaCalendario,
  type DiaCalendarioNuevo,
  type TipoCalendario,
} from "@/domain/liquidacion/CalendarioFeriados";
import {
  validarPorcentajeDiaEspecial,
  type CasoPagoDiaEspecial,
  type DiaEspecialParaPago,
  type PorcentajeDiaEspecialNuevo,
  type PorcentajeDiaEspecialVigente,
  type ResultadoPagoDiasEspeciales,
} from "@/domain/liquidacion/PagoDiasEspeciales";
import { textoHoras, textoPesos } from "./HorasExtraLiquidacion";
import type { DiaCalendarioVista } from "./CalendarioFeriados";

export type {
  CasoPagoDiaEspecial,
  DiaEspecialParaPago,
  PorcentajeDiaEspecialNuevo,
  PorcentajeDiaEspecialVigente,
  ResultadoPagoDiasEspeciales,
};

/**
 * TK-103 · UC-101 (RN-LIQ-51): porcentajes de pago de días especiales por
 * empresa, caso y vigencia, en milésimas (100 % = 100000). Permiso:
 * `conceptos:administrar`, igual que los recargos de horas (UC-43); los
 * valores iniciales se siembran para cada empresa y se validan con el
 * contador. La persistencia vuelve a verificar permiso y vigencia en la base.
 */
export interface PorcentajeDiaEspecialVista extends PorcentajeDiaEspecialVigente {
  readonly empresaId: EmpresaId;
  readonly motivo: string | null;
}

export interface RegistroPorcentajesDiasEspeciales {
  guardar(actor: ContextoUsuario, datos: PorcentajeDiaEspecialNuevo): Promise<void>;
  consultar(actor: ContextoUsuario, empresaId: EmpresaId): Promise<readonly PorcentajeDiaEspecialVista[]>;
}

export function crearGuardarPorcentajeDiaEspecial(
  registro: Pick<RegistroPorcentajesDiasEspeciales, "guardar">,
) {
  return async (actor: ContextoUsuario, datos: PorcentajeDiaEspecialNuevo): Promise<void> => {
    exigirPermiso(actor, "conceptos:administrar");
    await registro.guardar(actor, validarPorcentajeDiaEspecial(datos));
  };
}

export function crearConsultarPorcentajesDiasEspeciales(
  registro: Pick<RegistroPorcentajesDiasEspeciales, "consultar">,
) {
  return async (
    actor: ContextoUsuario, empresaId: EmpresaId,
  ): Promise<readonly PorcentajeDiaEspecialVista[]> => {
    exigirPermiso(actor, "conceptos:administrar");
    return registro.consultar(actor, empresaId);
  };
}

/**
 * TK-103 · UC-102: importación de feriados del año. La fuente externa vive
 * detrás del puerto `FuenteFeriados` (la implementación HTTP está en
 * infraestructura); los tests usan una fuente falsa y nunca llaman a internet.
 * Previsualizar no guarda nada: marca las fechas ya cargadas. Confirmar
 * vuelve a consultar la fuente y guarda solo las fechas seleccionadas que
 * no existen, en una sola transacción auditada.
 */
export interface DiaExternoFeriado {
  readonly fecha: string;
  readonly nombre: string;
  readonly tipo: TipoCalendario;
}

export interface FuenteFeriados {
  obtener(anio: number): Promise<{
    readonly dias: readonly DiaExternoFeriado[];
    readonly avisos: readonly string[];
  }>;
}

export interface RegistroImportacionFeriados {
  consultarCalendario(
    actor: ContextoUsuario, desde: string, hasta: string,
  ): Promise<readonly DiaCalendarioVista[]>;
  /** Inserta los días en una transacción; devuelve cuántos entraron (los repetidos se saltean). */
  guardarDiasImportados(actor: ContextoUsuario, datos: readonly DiaCalendarioNuevo[]): Promise<number>;
}

export interface DiaImportacionVista extends DiaExternoFeriado {
  readonly yaExiste: boolean;
}

export interface PrevisualizacionImportacionFeriados {
  readonly anio: number;
  readonly dias: readonly DiaImportacionVista[];
  readonly avisos: readonly string[];
}

export interface ResultadoImportacionFeriados {
  readonly insertados: number;
  readonly yaExistentes: readonly string[];
  readonly noEncontradas: readonly string[];
}

const ANIO_MINIMO = 2000;
const ANIO_MAXIMO = 2100;

function validarAnioImportacion(anio: number): number {
  if (!Number.isInteger(anio) || anio < ANIO_MINIMO || anio > ANIO_MAXIMO) {
    throw new DomainError("FER-IMPORTACION-ANIO-INVALIDO", { anio });
  }
  return anio;
}

async function obtenerDeFuente(
  fuente: FuenteFeriados, anio: number,
): Promise<{ dias: readonly DiaExternoFeriado[]; avisos: readonly string[] }> {
  try {
    return await fuente.obtener(anio);
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError("FER-IMPORTACION-NO-DISPONIBLE", { anio });
  }
}

function rangoDelAnio(anio: number): { desde: string; hasta: string } {
  return { desde: `${anio}-01-01`, hasta: `${anio}-12-31` };
}

export function crearPrevisualizarImportacionFeriados(
  fuente: FuenteFeriados,
  registro: Pick<RegistroImportacionFeriados, "consultarCalendario">,
) {
  return async (actor: ContextoUsuario, anio: number): Promise<PrevisualizacionImportacionFeriados> => {
    exigirPermiso(actor, "feriados:administrar");
    const anioValido = validarAnioImportacion(anio);
    const externa = await obtenerDeFuente(fuente, anioValido);
    const rango = rangoDelAnio(anioValido);
    const cargados = await registro.consultarCalendario(actor, rango.desde, rango.hasta);
    const existe = new Set(cargados.map((dia) => dia.fecha));
    const dias = externa.dias
      .map((dia) => validarDiaCalendario(dia))
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((dia) => ({
        fecha: dia.fecha,
        nombre: dia.nombre,
        tipo: dia.tipo,
        yaExiste: existe.has(dia.fecha),
      }));
    return { anio: anioValido, dias, avisos: [...externa.avisos] };
  };
}

export function crearConfirmarImportacionFeriados(
  fuente: FuenteFeriados,
  registro: RegistroImportacionFeriados,
) {
  return async (
    actor: ContextoUsuario, anio: number, fechasSeleccionadas: readonly string[],
  ): Promise<ResultadoImportacionFeriados> => {
    exigirPermiso(actor, "feriados:administrar");
    const anioValido = validarAnioImportacion(anio);
    const externa = await obtenerDeFuente(fuente, anioValido);
    const rango = rangoDelAnio(anioValido);
    const cargados = await registro.consultarCalendario(actor, rango.desde, rango.hasta);
    const existe = new Set(cargados.map((dia) => dia.fecha));
    const porFecha = new Map(externa.dias.map((dia) => [dia.fecha, dia]));

    const seleccionadas = [...new Set(fechasSeleccionadas)].sort();
    const yaExistentes: string[] = [];
    const noEncontradas: string[] = [];
    const nuevos: DiaCalendarioNuevo[] = [];
    for (const fecha of seleccionadas) {
      if (existe.has(fecha)) {
        yaExistentes.push(fecha);
        continue;
      }
      const externaDia = porFecha.get(fecha);
      if (!externaDia) {
        noEncontradas.push(fecha);
        continue;
      }
      nuevos.push(validarDiaCalendario(externaDia));
    }
    const insertados = nuevos.length > 0
      ? await registro.guardarDiasImportados(actor, nuevos)
      : 0;
    return { insertados, yaExistentes, noEncontradas };
  };
}

const NOMBRE_POR_CASO: Readonly<Record<CasoPagoDiaEspecial, string>> = {
  FERIADO_TRABAJADO: "Adicional por feriado trabajado",
  FERIADO_NO_TRABAJADO: "Feriado nacional no trabajado",
  NO_LABORABLE_TRABAJADO: "Adicional por día no laborable trabajado",
  NO_LABORABLE_NO_TRABAJADO: "Día no laborable pago no trabajado",
};

/**
 * TK-103 · RN-LIQ-55: conceptos sintéticos de etapa BRUTO, uno por rubro
 * (caso y porcentaje aplicado), con el mismo patrón que las horas extra de
 * TK-67: la suma de los montos es el bruto del cálculo y cada fila congela
 * caso, horas, valor hora base, porcentaje e importe en la descripción. El
 * código lleva el caso y, si el mismo caso pagó con dos porcentajes en el
 * período, el segundo rubro distingue por sus milésimas. Van en el orden
 * 32750+i, antes de las horas extra (32760) y del presentismo (32767); no
 * se genera ningún concepto con importe cero.
 */
export function conceptosPagoDiasEspecialesEtapa(calculo: ResultadoPagoDiasEspeciales) {
  const vistos = new Set<CasoPagoDiaEspecial>();
  return calculo.detallePorCaso
    .filter((detalle) => detalle.importeCentavos > 0)
    .map((detalle, indice) => {
      const repetido = vistos.has(detalle.caso);
      vistos.add(detalle.caso);
      return {
        codigo: repetido ? `__${detalle.caso}_${detalle.milesimas}__` : `__${detalle.caso}__`,
        tipo: "BONIFICACION" as const,
        tasa: 0,
        desde: detalle.vigenteDesde,
        hasta: null,
        etapa: "BRUTO" as const,
        base: "BRUTO_SIN_FALTAS" as const,
        forma: "FIJO" as const,
        montoCentavos: detalle.importeCentavos,
        ordenAplicacion: 32750 + indice,
        conceptoId: 0,
        valorId: 0,
        nombre: `${NOMBRE_POR_CASO[detalle.caso]} (${textoHoras(detalle.horas)} h al ${detalle.milesimas / 1000} % · valor hora ${textoPesos(detalle.valorHoraBaseCentavos)})`,
        orden: 32750 + indice,
      };
    });
}
