import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";

export interface ReciboVista {
  id: number;
  anio: number;
  mes: number;
  pagadaEn: string;
  empleado: string;
  legajo: string;
  categoria: string | null;
  bruta: number | null;
  faltas: number | null;
  aportes: number | null;
  ajustes: number;
  netoRd: number | null;
  monotributo: number | null;
  neto: number | null;
  conceptos: { id: number; descripcion: string; tipo: string; importe: number;
    etapa: "BRUTO" | "NETO" | null; forma: "FIJO" | "PORCENTAJE" | null }[];
}

/** UC-38: el actor no elige el legajo; PostgreSQL aplica el alcance propio. */
export function crearConsultarMisRecibos(registro: { consultar(actor: ContextoUsuario): Promise<ReciboVista[]> }) {
  return (actor: ContextoUsuario) => {
    exigirPermiso(actor, "planilla:leer");
    if (!actor.empleadoId) throw new DomainError("AUT-FUERA-DE-ALCANCE");
    return registro.consultar(actor);
  };
}

/** UC-38 + T7.2: el PDF de una línea; otra línea devuelve null y la ruta responde 404. */
export function crearObtenerMiRecibo(registro: {
  obtener(actor: ContextoUsuario, lineaId: number): Promise<ReciboVista | null>;
}) {
  return (actor: ContextoUsuario, lineaId: number) => {
    exigirPermiso(actor, "planilla:leer");
    if (!actor.empleadoId) throw new DomainError("AUT-FUERA-DE-ALCANCE");
    return registro.obtener(actor, lineaId);
  };
}
