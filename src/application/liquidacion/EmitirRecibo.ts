import { exigirPermiso, exigirSesionVerificada } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";

export interface ReciboEmitidoVista {
  readonly id: number;
  readonly lineaId: number;
  readonly version: number;
  readonly huella: string;
  readonly repetida: boolean;
}

export interface LineaEmitibleVista {
  readonly lineaId: number;
  readonly legajo: string;
  readonly empleado: string;
  readonly anio: number;
  readonly mes: number;
  readonly pagadaEn: string;
  readonly neto: number | null;
  readonly reciboId: number | null;
  readonly version: number | null;
  readonly huella: string | null;
  readonly entregas: number;
}

export type MedioEntregaManual = "CORREO" | "PAPEL";

export interface DatosEntregaManual {
  readonly medio: MedioEntregaManual;
  readonly firmaModalidad: "SIN_FIRMA" | "ESCRITA";
  readonly incidencia: string | null;
}

/** UC-90 · RN-REC-02: emitir (o reemitir) el recibo de una línea pagada. La reemisión sin cambios devuelve la versión vigente. */
export function crearEmitirRecibo(registro: {
  emitir(actor: ContextoUsuario, lineaId: number): Promise<ReciboEmitidoVista>;
}) {
  return async (actor: ContextoUsuario, lineaId: number): Promise<ReciboEmitidoVista> => {
    exigirPermiso(actor, "recibos:emitir");
    return registro.emitir(actor, lineaId);
  };
}

/** UC-90: líneas pagadas de la empresa con su estado de emisión. */
export function crearListarLineasEmitibles(lector: {
  listar(actor: ContextoUsuario, anio: number | null, mes: number | null): Promise<readonly LineaEmitibleVista[]>;
}) {
  return async (actor: ContextoUsuario, anio: number | null, mes: number | null) => {
    exigirPermiso(actor, "recibos:emitir");
    return lector.listar(actor, anio, mes);
  };
}

/** UC-91 · RN-REC-03: entrega manual por correo o papel, con modalidad de firma e incidencia opcional. */
export function crearRegistrarEntregaManual(registro: {
  registrar(actor: ContextoUsuario, reciboId: number, datos: DatosEntregaManual): Promise<void>;
}) {
  return async (actor: ContextoUsuario, reciboId: number, datos: DatosEntregaManual): Promise<void> => {
    exigirPermiso(actor, "recibos:emitir");
    await registro.registrar(actor, reciboId, {
      ...datos,
      incidencia: datos.incidencia?.trim() ? datos.incidencia.trim() : null,
    });
  };
}

/**
 * UC-91 · RN-REC-03: la entrega web se registra al descargar el PDF propio.
 * Devuelve si quedó registrada (false cuando el recibo no está emitido o no
 * es propio: la base decide el alcance y nunca bloquea la descarga).
 */
export function crearRegistrarEntregaWeb(registro: {
  registrarWeb(actor: ContextoUsuario, lineaId: number): Promise<boolean>;
}) {
  return async (actor: ContextoUsuario, lineaId: number): Promise<boolean> => {
    exigirSesionVerificada(actor);
    if (!actor.empleadoId) throw new DomainError("AUT-FUERA-DE-ALCANCE");
    if (actor.empresaId !== null) exigirPermiso(actor, "planilla:leer");
    return registro.registrarWeb(actor, lineaId);
  };
}
