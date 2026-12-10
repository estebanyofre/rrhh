import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";

export const permisosIndicadores = ["reportes:sueldos", "reportes:disciplina", "reportes:vacaciones"] as const;
export type BloqueIndicador = "sueldos" | "disciplina" | "vacaciones";
export function esBloqueIndicador(bloque: unknown): bloque is BloqueIndicador {
  return bloque === "sueldos" || bloque === "disciplina" || bloque === "vacaciones";
}

export interface FiltrosIndicadores {
  periodo: "mes" | "trimestre" | "anio";
  mes: string;
  desde: string;
  hastaExclusivo: string;
  unidad: number | null;
  categoria: number | null;
  formaPago: number | null;
  nivel: number | null;
  tipo: number | null;
}

export interface OpcionIndicador { id: number; nombre: string }
export interface OpcionesIndicadores {
  unidades: OpcionIndicador[];
  categorias: OpcionIndicador[];
  formas: OpcionIndicador[];
  niveles: OpcionIndicador[];
  tipos: OpcionIndicador[];
  umbral: number;
  umbralRiesgo: number;
}

export interface ValorIndicador {
  grupo: string;
  valores: (number | null)[];
  protegido?: boolean;
}

export interface BloqueIndicadoresVista {
  id: BloqueIndicador;
  resumen: ValorIndicador;
  anterior?: ValorIndicador;
  tendencia: ValorIndicador[];
  unidades: ValorIndicador[];
  categorias?: ValorIndicador[];
  riesgo?: { id: number; nombre: string; unidad: string; sanciones: number }[];
}

export interface IndicadoresVista {
  opciones: OpcionesIndicadores;
  bloques: BloqueIndicadoresVista[];
}

export function crearConsultarIndicadores(registro: {
  consultar(actor: ContextoUsuario, filtros: FiltrosIndicadores, bloque?: BloqueIndicador): Promise<IndicadoresVista>;
}) {
  return (actor: ContextoUsuario, filtros: FiltrosIndicadores, bloque?: BloqueIndicador) => {
    if (bloque ? !actor.permisos.has(`reportes:${bloque}`) : !permisosIndicadores.some((permiso) => actor.permisos.has(permiso))) {
      throw new DomainError("AUT-SIN-PERMISO");
    }
    return registro.consultar(actor, filtros, bloque);
  };
}
