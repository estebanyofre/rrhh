import { exigirPermiso, exigirSesionVerificada } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { exigirContenidoRecibo } from "@/domain/liquidacion/Recibo";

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
  /** TK-74 · RN-REC-01/02: datos del art. 138 y versión emitida, cuando existen. */
  empleador?: string | null;
  empleadorCuit?: string | null;
  trabajadorCuit?: string | null;
  fechaIngreso?: string | null;
  emitidoVersion?: number | null;
  huella?: string | null;
  entregadoEn?: string | null;
}

/**
 * UC-38 · RN-REC-04: con empresa activa exige planilla:leer. El exempleado
 * (sin empresa activa pero con legajo vinculado) conserva el acceso acotado
 * a sus propias líneas pagadas: el alcance real lo aplica la base
 * (`legajo_para_recibos`), acá solo se exige sesión verificada y vínculo.
 */
function exigirAccesoRecibos(actor: ContextoUsuario): void {
  if (actor.empresaId === null) {
    exigirSesionVerificada(actor);
    if (!actor.empleadoId) throw new DomainError("AUT-FUERA-DE-ALCANCE");
    return;
  }
  exigirPermiso(actor, "planilla:leer");
  if (!actor.empleadoId) throw new DomainError("AUT-FUERA-DE-ALCANCE");
}

/** TK-74 · RN-REC-01: el PDF solo se genera con el contenido completo del art. 138. */
export function exigirContenidoImprimible(recibo: ReciboVista): void {
  exigirContenidoRecibo({
    empleador: recibo.empleador ?? null,
    empleadorCuit: recibo.empleadorCuit ?? null,
    trabajador: recibo.empleado,
    trabajadorCuit: recibo.trabajadorCuit ?? null,
    legajo: recibo.legajo,
    categoria: recibo.categoria,
    fechaPago: recibo.pagadaEn,
    neto: recibo.neto,
  });
}

/** UC-38: el actor no elige el legajo; PostgreSQL aplica el alcance propio. */
export function crearConsultarMisRecibos(registro: { consultar(actor: ContextoUsuario): Promise<ReciboVista[]> }) {
  return async (actor: ContextoUsuario) => {
    exigirAccesoRecibos(actor);
    return registro.consultar(actor);
  };
}

/** UC-38 + T7.2: el PDF de una línea; otra línea devuelve null y la ruta responde 404. */
export function crearObtenerMiRecibo(registro: {
  obtener(actor: ContextoUsuario, lineaId: number): Promise<ReciboVista | null>;
}) {
  return async (actor: ContextoUsuario, lineaId: number) => {
    exigirAccesoRecibos(actor);
    return registro.obtener(actor, lineaId);
  };
}
