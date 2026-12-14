import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

/** TK-75 · RN-MIX-01 (UC-92): validación registrada del servicio independiente. */
export interface DatosValidacionServicio {
  readonly vigenteDesde: string;
  readonly fuente: string;
  readonly validadoPor: string | null;
  readonly motivo: string | null;
}

export interface ValidacionServicioVista {
  readonly empleadoId: number;
  readonly vigenteDesde: string;
  readonly vigenteHasta: string | null;
  readonly fuente: string;
  readonly validadoPor: string | null;
  readonly motivo: string | null;
}

/** UC-92 · RN-MIX-01: RRHH registra la validación con fuente (del estudio) y vigencia. */
export function crearGuardarValidacionServicio(registro: {
  guardar(actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosValidacionServicio): Promise<void>;
}) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosValidacionServicio): Promise<void> => {
    exigirPermiso(actor, "personal:escribir");
    if (datos.fuente.trim() === "") throw new DomainError("MIX-FUENTE-REQUERIDA");
    await registro.guardar(actor, empleadoId, {
      vigenteDesde: datos.vigenteDesde,
      fuente: datos.fuente.trim(),
      validadoPor: datos.validadoPor?.trim() ? datos.validadoPor.trim() : null,
      motivo: datos.motivo?.trim() ? datos.motivo.trim() : null,
    });
  };
}

/** TK-75 · RN-MIX-03: pago del circuito separado de servicios independientes. */
export interface DatosPagoServicio {
  readonly empleadoId: EmpleadoId;
  readonly fecha: string;
  readonly importeCentavos: number;
  readonly comprobanteTipo: string;
  readonly comprobanteNumero: string;
  readonly concepto: string;
}

export interface PagoServicioVista {
  readonly id: number;
  readonly empleadoId: number;
  readonly legajo: string;
  readonly empleado: string;
  readonly fecha: string;
  readonly importeCentavos: number;
  readonly comprobanteTipo: string;
  readonly comprobanteNumero: string;
  readonly concepto: string;
}

/** UC-93 · RN-MIX-03: registrar un pago de servicio independiente con su comprobante. */
export function crearRegistrarPagoServicio(registro: {
  registrar(actor: ContextoUsuario, datos: DatosPagoServicio): Promise<void>;
}) {
  return async (actor: ContextoUsuario, datos: DatosPagoServicio): Promise<void> => {
    exigirPermiso(actor, "servicios:registrar");
    if (!Number.isSafeInteger(datos.importeCentavos) || datos.importeCentavos <= 0) {
      throw new DomainError("MIX-IMPORTE-INVALIDO");
    }
    if (datos.comprobanteTipo.trim() === "" || datos.comprobanteNumero.trim() === "") {
      throw new DomainError("SER-COMPROBANTE-REQUERIDO");
    }
    await registro.registrar(actor, {
      ...datos,
      comprobanteTipo: datos.comprobanteTipo.trim(),
      comprobanteNumero: datos.comprobanteNumero.trim(),
      concepto: datos.concepto.trim(),
    });
  };
}

/** UC-93: pagos del circuito separado (Finanzas y RRHH lo consultan). */
export function crearListarPagosServicio(lector: {
  listar(actor: ContextoUsuario, desde: string | null, hasta: string | null): Promise<readonly PagoServicioVista[]>;
}) {
  return async (actor: ContextoUsuario, desde: string | null, hasta: string | null) => {
    exigirPermiso(actor, "servicios:leer");
    return lector.listar(actor, desde, hasta);
  };
}
