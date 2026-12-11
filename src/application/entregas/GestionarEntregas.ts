import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { validarLineaEntrega, type EstadoDevolucion, type SeguimientoArticulo, type TipoEntrega, type UnidadMedida } from "@/domain/entregas/Entregas";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * Casos de uso de entregas, equipos, depósitos y stock (UC-47 a UC-50, TK-19).
 * Cada uno verifica permiso antes de tocar datos (RN-AUT-03); la base repite
 * permiso, alcance, bloqueo de saldos y reglas en funciones `private.*`.
 */
export interface ComandoDeposito {
  readonly codigo: string;
  readonly nombre: string;
}

export interface ComandoArticulo {
  readonly id?: number | null;
  readonly codigo: string;
  readonly nombre: string;
  readonly unidadMedida: UnidadMedida;
  readonly seguimiento: SeguimientoArticulo;
  readonly requiereDevolucion: boolean;
  readonly renovacionMeses: number | null;
  readonly variantes: readonly string[];
}

export interface ComandoEquipo {
  readonly articuloId: number;
  readonly depositoId: number;
  readonly codigoInterno: string;
  readonly marca?: string | null;
  readonly modelo?: string | null;
  readonly serie?: string | null;
  readonly imei?: string | null;
  readonly patente?: string | null;
  readonly chasis?: string | null;
}

export type ComandoMovimientoStock =
  | {
      readonly tipo: "INGRESO" | "AJUSTE";
      readonly depositoId: number;
      readonly articuloId: number;
      readonly varianteId: number | null;
      /** Ingreso: positiva. Ajuste: distinta de cero, puede ser negativa. */
      readonly cantidad: number;
      readonly fecha: string;
      readonly motivo?: string | null;
    }
  | {
      readonly tipo: "TRASLADO";
      readonly origenId: number;
      readonly destinoId: number;
      readonly articuloId: number;
      readonly varianteId: number | null;
      readonly cantidad: number;
      readonly fecha: string;
      readonly motivo?: string | null;
    };

export interface ComandoLineaEntrega {
  readonly articuloId: number;
  readonly varianteId: number | null;
  readonly depositoId: number;
  readonly equipoId: number | null;
  readonly cantidad: number;
  readonly tipo: TipoEntrega;
  readonly motivo?: string | null;
  readonly reiniciaPlazo: boolean;
}

export interface ComandoEntrega {
  readonly empleadoId: EmpleadoId;
  readonly fecha: string;
  readonly claveIdempotencia: string;
  readonly observacion?: string | null;
  readonly constanciaDocumentoId?: number | null;
  readonly lineas: readonly ComandoLineaEntrega[];
}

export interface ComandoDevolucion {
  readonly lineaId: number;
  readonly fecha: string;
  readonly cantidad: number;
  readonly estado: EstadoDevolucion;
  readonly depositoId: number | null;
  readonly motivo?: string | null;
}

export interface ComandoEditarDeposito extends ComandoDeposito {
  readonly id: number;
}

export interface RegistroEntregas {
  crearDeposito(actor: ContextoUsuario, comando: ComandoDeposito): Promise<void>;
  editarDeposito(actor: ContextoUsuario, comando: ComandoEditarDeposito): Promise<void>;
  guardarArticulo(actor: ContextoUsuario, comando: ComandoArticulo): Promise<void>;
  desactivarArticulo(actor: ContextoUsuario, articuloId: number): Promise<void>;
  desactivarDeposito(actor: ContextoUsuario, depositoId: number): Promise<void>;
  registrarEquipo(actor: ContextoUsuario, comando: ComandoEquipo): Promise<void>;
  darDeBajaEquipo(actor: ContextoUsuario, equipoId: number, motivo: string | null): Promise<void>;
  moverStock(actor: ContextoUsuario, comando: ComandoMovimientoStock): Promise<void>;
  registrarEntrega(actor: ContextoUsuario, comando: ComandoEntrega): Promise<number>;
  registrarDevolucion(actor: ContextoUsuario, comando: ComandoDevolucion): Promise<void>;
}

/** UC-47: alta de un depósito. */
export function crearRegistrarDeposito(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, comando: ComandoDeposito) => {
    exigirPermiso(actor, "equipos:administrar");
    if (!comando.codigo.trim() || !comando.nombre.trim()) throw new DomainError("EQU-DATOS-INCOMPLETOS");
    return registro.crearDeposito(actor, comando);
  };
}

/** UC-47: edición de un depósito existente. */
export function crearEditarDeposito(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, comando: ComandoEditarDeposito) => {
    exigirPermiso(actor, "equipos:administrar");
    if (!comando.codigo.trim() || !comando.nombre.trim()) throw new DomainError("EQU-DATOS-INCOMPLETOS");
    return registro.editarDeposito(actor, comando);
  };
}

/** UC-47: alta o edición del catálogo de artículos y variantes. */
export function crearGuardarArticulo(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, comando: ComandoArticulo) => {
    exigirPermiso(actor, "equipos:administrar");
    if (!comando.codigo.trim() || !comando.nombre.trim()) throw new DomainError("EQU-DATOS-INCOMPLETOS");
    if (comando.renovacionMeses !== null && (!Number.isInteger(comando.renovacionMeses) || comando.renovacionMeses <= 0)) {
      throw new DomainError("EQU-PLAZO-INVALIDO", { meses: comando.renovacionMeses });
    }
    return registro.guardarArticulo(actor, comando);
  };
}

/** UC-47: inactivar un artículo (nunca borrar lo que tiene historia, RN-EQU-03). */
export function crearDesactivarArticulo(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, articuloId: number) => {
    exigirPermiso(actor, "equipos:administrar");
    return registro.desactivarArticulo(actor, articuloId);
  };
}

/** UC-47: inactivar un depósito (RN-EQU-03). */
export function crearDesactivarDeposito(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, depositoId: number) => {
    exigirPermiso(actor, "equipos:administrar");
    return registro.desactivarDeposito(actor, depositoId);
  };
}

/** UC-47: registrar un equipo identificado (RN-EQU-04). */
export function crearRegistrarEquipo(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, comando: ComandoEquipo) => {
    exigirPermiso(actor, "equipos:administrar");
    if (!comando.codigoInterno.trim()) throw new DomainError("EQU-DATOS-INCOMPLETOS");
    return registro.registrarEquipo(actor, comando);
  };
}

/** UC-47: baja definitiva de un equipo no asignado (RN-EQU-04). */
export function crearDarDeBajaEquipo(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, equipoId: number, motivo: string | null) => {
    exigirPermiso(actor, "equipos:administrar");
    return registro.darDeBajaEquipo(actor, equipoId, motivo);
  };
}

/** UC-48: ingreso, ajuste o traslado de stock (RN-EQU-01, RN-EQU-12). */
export function crearMoverStock(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, comando: ComandoMovimientoStock) => {
    exigirPermiso(actor, "equipos:operar");
    if (comando.tipo === "AJUSTE") {
      if (comando.cantidad === 0) throw new DomainError("EQU-CANTIDAD-INVALIDA", { cantidad: 0 });
      if (!comando.motivo?.trim()) throw new DomainError("EQU-MOTIVO-REQUERIDO");
    } else if (!Number.isInteger(comando.cantidad) || comando.cantidad <= 0) {
      throw new DomainError("EQU-CANTIDAD-INVALIDA", { cantidad: comando.cantidad });
    }
    if (comando.tipo === "TRASLADO" && comando.origenId === comando.destinoId) {
      throw new DomainError("EQU-TRASLADO-MISMO-DEPOSITO");
    }
    return registro.moverStock(actor, comando);
  };
}

/** UC-49: registrar una entrega múltiple desde el legajo (RN-EQU-02). */
export function crearRegistrarEntrega(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, comando: ComandoEntrega) => {
    exigirPermiso(actor, "equipos:operar");
    if (comando.lineas.length === 0) throw new DomainError("EQU-SIN-LINEAS");
    if (!comando.claveIdempotencia.trim()) throw new DomainError("EQU-DATOS-INCOMPLETOS");
    for (const linea of comando.lineas) validarLineaEntrega(linea);
    return registro.registrarEntrega(actor, comando);
  };
}

/** UC-50: registrar una devolución parcial o total (RN-EQU-05, RN-EQU-06). */
export function crearRegistrarDevolucion(registro: RegistroEntregas) {
  return async (actor: ContextoUsuario, comando: ComandoDevolucion) => {
    exigirPermiso(actor, "equipos:operar");
    if (!Number.isInteger(comando.cantidad) || comando.cantidad <= 0) {
      throw new DomainError("EQU-CANTIDAD-INVALIDA", { cantidad: comando.cantidad });
    }
    if (comando.estado === "APTA" && comando.depositoId === null) {
      throw new DomainError("EQU-DEPOSITO-REQUERIDO");
    }
    return registro.registrarDevolucion(actor, comando);
  };
}
