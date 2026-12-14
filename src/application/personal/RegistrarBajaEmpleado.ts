import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import type { EmpleadoId } from "@/domain/shared/Ids";

export interface ResultadoPreparacionConfirmacionMcp {
  readonly confirmacionId: number;
  readonly expiraEn: string;
  readonly resumen: Readonly<Record<string, unknown>>;
  readonly repetida: boolean;
}

export interface ResultadoBajaEmpleadoMcp {
  readonly empleadoId: EmpleadoId;
  readonly repetida: boolean;
}

export interface RegistroBajaEmpleadoMcp {
  prepararBajaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: EmpleadoId, fechaEgreso: string, motivo: string,
  ): Promise<ResultadoPreparacionConfirmacionMcp>;
  ejecutarBajaMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number,
    id: EmpleadoId, fechaEgreso: string, motivo: string,
  ): Promise<ResultadoBajaEmpleadoMcp>;
}

/** TK-89 · UC-08 por MCP: prepara una baja para aprobación web de RRHH/ADMIN. */
export function crearPrepararBajaEmpleadoMcp(registro: Pick<RegistroBajaEmpleadoMcp, "prepararBajaMcp">) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, id: EmpleadoId, fechaEgreso: string, motivo: string,
  ): Promise<ResultadoPreparacionConfirmacionMcp> => {
    exigirPermiso(actor, "personal:escribir");
    return registro.prepararBajaMcp(actor, sello, id, fechaEgreso, motivo.trim());
  };
}

/** TK-89 · UC-08 por MCP: ejecuta solo una confirmación web vigente. */
export function crearRegistrarBajaEmpleadoMcp(registro: Pick<RegistroBajaEmpleadoMcp, "ejecutarBajaMcp">) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number,
    id: EmpleadoId, fechaEgreso: string, motivo: string,
  ): Promise<ResultadoBajaEmpleadoMcp> => {
    exigirPermiso(actor, "personal:escribir");
    return registro.ejecutarBajaMcp(actor, sello, confirmacionId, id, fechaEgreso, motivo.trim());
  };
}

export function crearRegistrarBajaEmpleado(registro: {
  registrarBaja(actor: ContextoUsuario, id: EmpleadoId, fechaEgreso: string, motivo: string): Promise<void>;
}) {
  return (actor: ContextoUsuario, id: EmpleadoId, fechaEgreso: string, motivo: string) => {
    exigirPermiso(actor, "personal:escribir");
    return registro.registrarBaja(actor, id, fechaEgreso, motivo);
  };
}
