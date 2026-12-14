import { exigirPermiso, exigirSesionVerificada } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { IdDe } from "@/domain/shared/Ids";
import {
  construirCsvExportacion,
  parsearResultadosImportados,
  type DatosExportacionConciliacion,
  type ResultadoImportado,
} from "@/domain/liquidacion/Conciliacion";

export type PeriodoLiquidacionId = IdDe<"PeriodoLiquidacion">;

export interface DatosConciliacionPeriodo extends DatosExportacionConciliacion {
  readonly anio: number;
  readonly mes: number;
  readonly estadoPlanilla: string | null;
}

export interface ExportacionConciliacionVista {
  readonly contenido: string;
  readonly nombreArchivo: string;
  readonly version: number;
  readonly huella: string;
  readonly repetida: boolean;
}

export interface LineaConciliadaVista {
  readonly legajo: string;
  readonly empleado: string;
  readonly netoCentavos: number | null;
  readonly resultadoId: number | null;
  readonly estadoResultado: string | null;
  readonly netoOficialCentavos: number | null;
  readonly diferenciaCentavos: number | null;
  readonly constanciaNumero: string | null;
  readonly observacion: string | null;
  readonly estadoConciliacion: string;
  readonly rectificativas: number;
}

export interface ResumenConciliacionVista {
  readonly anio: number;
  readonly mes: number;
  readonly estadoPlanilla: string | null;
  readonly empresaCuit: string | null;
  readonly ultimaExportacionVersion: number | null;
  readonly ultimaExportacionHuella: string | null;
  readonly lineas: readonly LineaConciliadaVista[];
}

/** UC-94 · RN-CON-01: exportar la liquidación del período para el estudio, versionada. */
export function crearExportarConciliacion(registro: {
  obtenerDatos(actor: ContextoUsuario, periodoId: PeriodoLiquidacionId): Promise<DatosConciliacionPeriodo | null>;
  guardarExportacion(
    actor: ContextoUsuario, periodoId: PeriodoLiquidacionId, contenido: string, resumen: { lineas: number },
  ): Promise<{ version: number; huella: string; repetida: boolean }>;
}) {
  return async (actor: ContextoUsuario, periodoId: PeriodoLiquidacionId): Promise<ExportacionConciliacionVista> => {
    exigirPermiso(actor, "conciliacion:exportar");
    const datos = await registro.obtenerDatos(actor, periodoId);
    if (!datos) throw new DomainError("CON-PERIODO-NO-ENCONTRADO");
    if (!datos.empresaCuit) throw new DomainError("REC-CONTENIDO-INCOMPLETO", { faltantes: "empleadorCuit" });
    const contenido = construirCsvExportacion(datos);
    const { version, huella, repetida } = await registro.guardarExportacion(actor, periodoId, contenido, { lineas: datos.lineas.length });
    return {
      contenido,
      nombreArchivo: `conciliacion-${datos.periodo}-v${version}.csv`,
      version,
      huella,
      repetida,
    };
  };
}

/** UC-95 · RN-CON-02: importar resultados del estudio validando empresa y período del archivo. */
export function crearImportarResultadosEstudio(registro: {
  obtenerDatos(actor: ContextoUsuario, periodoId: PeriodoLiquidacionId): Promise<DatosConciliacionPeriodo | null>;
  registrar(
    actor: ContextoUsuario, periodoId: PeriodoLiquidacionId, texto: string, resultados: readonly ResultadoImportado[],
  ): Promise<{ importacionId: number; repetida: boolean; filas: number }>;
}) {
  return async (
    actor: ContextoUsuario, periodoId: PeriodoLiquidacionId, texto: string,
  ): Promise<{ importacionId: number; repetida: boolean; filas: number }> => {
    exigirPermiso(actor, "conciliacion:importar");
    const resultados = parsearResultadosImportados(texto);
    const datos = await registro.obtenerDatos(actor, periodoId);
    if (!datos) throw new DomainError("CON-PERIODO-NO-ENCONTRADO");
    if (resultados.some((r) => r.empresaCuit !== datos.empresaCuit)) {
      throw new DomainError("CON-EMPRESA-INCORRECTA");
    }
    if (resultados.some((r) => r.periodo !== datos.periodo)) {
      throw new DomainError("CON-PERIODO-INCORRECTO");
    }
    return registro.registrar(actor, periodoId, texto, resultados);
  };
}

/** UC-96 · RN-CON-03: el resumen de conciliación del período para la pantalla de la planilla. */
export function crearConsultarConciliacion(lector: {
  resumen(actor: ContextoUsuario, periodoId: PeriodoLiquidacionId): Promise<ResumenConciliacionVista | null>;
}) {
  return async (actor: ContextoUsuario, periodoId: PeriodoLiquidacionId): Promise<ResumenConciliacionVista | null> => {
    exigirSesionVerificada(actor);
    if (!actor.permisos.has("conciliacion:exportar") && !actor.permisos.has("conciliacion:importar")) {
      throw new DomainError("AUT-SIN-PERMISO", { permiso: "conciliacion:exportar" });
    }
    return lector.resumen(actor, periodoId);
  };
}

/** UC-96 · RN-CON-04: rectificativa registrada sin tocar la planilla pagada. */
export function crearRegistrarRectificativa(registro: {
  registrar(actor: ContextoUsuario, resultadoId: number, importeCentavos: number, motivo: string): Promise<void>;
}) {
  return async (actor: ContextoUsuario, resultadoId: number, importeCentavos: number, motivo: string): Promise<void> => {
    exigirPermiso(actor, "conciliacion:importar");
    const limpio = motivo.trim();
    if (!limpio) throw new DomainError("CON-MOTIVO-REQUERIDO");
    if (!Number.isSafeInteger(importeCentavos) || importeCentavos === 0) {
      throw new DomainError("CON-IMPORTE-INVALIDO");
    }
    await registro.registrar(actor, resultadoId, importeCentavos, limpio);
  };
}
