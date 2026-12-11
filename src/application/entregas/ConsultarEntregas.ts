import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EstadoDevolucion, SeguimientoArticulo, TipoEntrega, UnidadMedida } from "@/domain/entregas/Entregas";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * Consultas de entregas, equipos, depósitos y renovaciones (UC-51 y UC-52).
 * `equipos:leer` acota por alcance: un jefe solo sus unidades y un empleado
 * solo su legajo; Finanzas no tiene el permiso aunque tenga `personal:leer`.
 */
export interface DepositoVista {
  readonly id: number;
  readonly codigo: string;
  readonly nombre: string;
  readonly activo: boolean;
}

export interface VarianteVista {
  readonly id: number;
  readonly codigo: string;
}

export interface ArticuloVista {
  readonly id: number;
  readonly codigo: string;
  readonly nombre: string;
  readonly unidadMedida: UnidadMedida;
  readonly seguimiento: SeguimientoArticulo;
  readonly requiereDevolucion: boolean;
  readonly renovacionMeses: number | null;
  readonly activo: boolean;
  readonly variantes: readonly VarianteVista[];
}

export interface EquipoVista {
  readonly id: number;
  readonly articuloId: number;
  readonly articuloNombre: string;
  readonly depositoId: number;
  readonly depositoNombre: string;
  readonly codigoInterno: string;
  readonly detalle: string;
  readonly estado: "DISPONIBLE" | "ASIGNADO" | "NO_APTO" | "BAJA";
  readonly empleadoLegajo: string | null;
  readonly empleadoNombre: string | null;
}

export interface ExistenciaVista {
  readonly depositoId: number;
  readonly depositoNombre: string;
  readonly articuloId: number;
  readonly articuloNombre: string;
  readonly varianteCodigo: string | null;
  readonly unidadMedida: UnidadMedida;
  readonly cantidad: number;
  readonly total: number;
}

export interface MovimientoVista {
  readonly id: number;
  readonly fecha: string;
  readonly tipo: string;
  readonly depositoNombre: string;
  readonly articuloNombre: string;
  readonly varianteCodigo: string | null;
  readonly cantidadDelta: number;
  readonly motivo: string | null;
}

export interface LineaEntregaVista {
  readonly lineaId: number;
  readonly entregaId: number;
  readonly fecha: string;
  readonly articuloId: number;
  readonly articuloNombre: string;
  readonly varianteCodigo: string | null;
  readonly unidadMedida: UnidadMedida;
  readonly cantidad: number;
  readonly devuelto: number;
  readonly pendiente: number;
  readonly requiereDevolucion: boolean;
  readonly tipo: TipoEntrega;
  readonly motivo: string | null;
  readonly proximaRenovacion: string | null;
  readonly equipoCodigoInterno: string | null;
  readonly depositoNombre: string;
}

export interface DevolucionVista {
  readonly id: number;
  readonly lineaId: number;
  readonly fecha: string;
  readonly cantidad: number;
  readonly estado: EstadoDevolucion;
  readonly depositoNombre: string | null;
}

export interface EntregasLegajoVista {
  readonly empleadoId: EmpleadoId;
  readonly lineas: readonly LineaEntregaVista[];
  readonly devoluciones: readonly DevolucionVista[];
  readonly pendientes: readonly LineaEntregaVista[];
}

export interface OpcionArticuloEntrega {
  readonly id: number;
  readonly nombre: string;
  readonly unidadMedida: UnidadMedida;
  readonly seguimiento: SeguimientoArticulo;
  readonly requiereDevolucion: boolean;
  readonly renovacionMeses: number | null;
  readonly variantes: readonly VarianteVista[];
  readonly saldos: readonly { depositoId: number; varianteId: number | null; cantidad: number }[];
  readonly proximaRenovacionAnterior: string | null;
}

export interface OpcionesEntrega {
  readonly empleadoId: EmpleadoId;
  readonly nombreCompleto: string;
  readonly fechaEgreso: string | null;
  readonly depositos: readonly DepositoVista[];
  readonly articulos: readonly OpcionArticuloEntrega[];
  readonly equiposDisponibles: readonly {
    id: number; articuloId: number; depositoId: number; codigoInterno: string; detalle: string;
  }[];
  readonly documentos: readonly { id: number; titulo: string }[];
}

export interface RenovacionVista {
  readonly empleadoId: EmpleadoId;
  readonly legajo: string;
  readonly nombreCompleto: string;
  readonly unidadNombre: string | null;
  readonly articuloId: number;
  readonly articuloNombre: string;
  readonly varianteCodigo: string | null;
  readonly ultimaFecha: string;
  readonly proximaRenovacion: string;
  readonly vencida: boolean;
}

export interface FiltrosExistencias {
  readonly busqueda: string;
  readonly depositoId: number | null;
  readonly varianteCodigo: string | null;
}

export interface LectorEntregas {
  depositos(actor: ContextoUsuario): Promise<readonly DepositoVista[]>;
  articulos(actor: ContextoUsuario): Promise<readonly ArticuloVista[]>;
  equipos(actor: ContextoUsuario, busqueda: string): Promise<readonly EquipoVista[]>;
  existencias(actor: ContextoUsuario, filtros: FiltrosExistencias): Promise<readonly ExistenciaVista[]>;
  movimientos(actor: ContextoUsuario): Promise<readonly MovimientoVista[]>;
  legajo(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<EntregasLegajoVista | null>;
  opcionesEntrega(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<OpcionesEntrega | null>;
  renovaciones(actor: ContextoUsuario): Promise<readonly RenovacionVista[]>;
  pendientes(actor: ContextoUsuario, empleadoId: EmpleadoId): Promise<readonly LineaEntregaVista[]>;
}

export function crearConsultarExistencias(lector: LectorEntregas) {
  return async (actor: ContextoUsuario, filtros: FiltrosExistencias) => {
    exigirPermiso(actor, "equipos:leer");
    return lector.existencias(actor, filtros);
  };
}

export function crearConsultarDepositos(lector: LectorEntregas) {
  return async (actor: ContextoUsuario) => {
    exigirPermiso(actor, "equipos:leer");
    return lector.depositos(actor);
  };
}

export function crearConsultarArticulos(lector: LectorEntregas) {
  return async (actor: ContextoUsuario) => {
    exigirPermiso(actor, "equipos:leer");
    return lector.articulos(actor);
  };
}

export function crearBuscarEquipos(lector: LectorEntregas) {
  return async (actor: ContextoUsuario, busqueda: string) => {
    exigirPermiso(actor, "equipos:leer");
    return lector.equipos(actor, busqueda);
  };
}

export function crearConsultarMovimientos(lector: LectorEntregas) {
  return async (actor: ContextoUsuario) => {
    exigirPermiso(actor, "equipos:leer");
    return lector.movimientos(actor);
  };
}

export function crearConsultarEntregasLegajo(lector: LectorEntregas) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId) => {
    exigirPermiso(actor, "equipos:leer");
    return lector.legajo(actor, empleadoId);
  };
}

export function crearConsultarOpcionesEntrega(lector: LectorEntregas) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId) => {
    exigirPermiso(actor, "equipos:operar");
    return lector.opcionesEntrega(actor, empleadoId);
  };
}

export function crearConsultarRenovaciones(lector: LectorEntregas) {
  return async (actor: ContextoUsuario) => {
    exigirPermiso(actor, "equipos:leer");
    return lector.renovaciones(actor);
  };
}

export function crearConsultarPendientes(lector: LectorEntregas) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId) => {
    exigirPermiso(actor, "equipos:leer");
    return lector.pendientes(actor, empleadoId);
  };
}
