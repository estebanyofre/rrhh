import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";
import type { ResultadoPreparacionConfirmacionMcp } from "@/application/personal/RegistrarBajaEmpleado";

export interface DatosRegistroSancionMcp {
  readonly empleadoId: EmpleadoId;
  readonly nivelId: IdDe<"NivelSancion">;
  readonly fechaHecho: string;
  readonly fechaAplicacion: string;
  readonly titulo: string;
  readonly descripcion: string | null;
}

export interface ResultadoRegistroSancionMcp {
  readonly sancionId: number;
  readonly empleadoId: EmpleadoId;
  readonly repetida: boolean;
}

export interface ResultadoAnulacionSancionMcp {
  readonly sancionId: number;
  readonly empleadoId: EmpleadoId;
  readonly estado: string;
  readonly repetida: boolean;
}

export function normalizarDatosRegistroSancionMcp(
  datos: DatosRegistroSancionMcp,
): DatosRegistroSancionMcp {
  return {
    ...datos,
    titulo: datos.titulo.trim(),
    descripcion: datos.descripcion?.trim() ? datos.descripcion.trim() : null,
  };
}

/**
 * TK-89 · UC-20/21 por MCP. Preparar nunca registra ni anula: crea una
 * solicitud pendiente que RRHH/ADMIN aprueba en la web antes de ejecutar.
 */
export interface RegistroSancionesMcp {
  prepararRegistroMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosRegistroSancionMcp,
  ): Promise<ResultadoPreparacionConfirmacionMcp>;
  ejecutarRegistroMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number, datos: DatosRegistroSancionMcp,
  ): Promise<ResultadoRegistroSancionMcp>;
  prepararAnulacionMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, sancionId: IdDe<"Sancion">, motivo: string,
  ): Promise<ResultadoPreparacionConfirmacionMcp>;
  ejecutarAnulacionMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number,
    sancionId: IdDe<"Sancion">, motivo: string,
  ): Promise<ResultadoAnulacionSancionMcp>;
}

export function crearPrepararRegistroSancionMcp(
  registro: Pick<RegistroSancionesMcp, "prepararRegistroMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosRegistroSancionMcp,
  ): Promise<ResultadoPreparacionConfirmacionMcp> => {
    exigirPermiso(actor, "sanciones:registrar");
    return registro.prepararRegistroMcp(actor, sello, normalizarDatosRegistroSancionMcp(datos));
  };
}

export function crearRegistrarSancionMcp(
  registro: Pick<RegistroSancionesMcp, "ejecutarRegistroMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number, datos: DatosRegistroSancionMcp,
  ): Promise<ResultadoRegistroSancionMcp> => {
    exigirPermiso(actor, "sanciones:registrar");
    return registro.ejecutarRegistroMcp(
      actor, sello, confirmacionId, normalizarDatosRegistroSancionMcp(datos),
    );
  };
}

function exigirAnulacion(actor: ContextoUsuario): void {
  exigirPermiso(actor, "sanciones:anular");
  if (actor.perfil !== "RRHH") throw new DomainError("AUT-SIN-PERMISO");
}

export function crearPrepararAnulacionSancionMcp(
  registro: Pick<RegistroSancionesMcp, "prepararAnulacionMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, sancionId: IdDe<"Sancion">, motivo: string,
  ): Promise<ResultadoPreparacionConfirmacionMcp> => {
    exigirAnulacion(actor);
    const limpio = motivo.trim();
    if (!limpio) throw new DomainError("SAN-MOTIVO-REQUERIDO");
    return registro.prepararAnulacionMcp(actor, sello, sancionId, limpio);
  };
}

export function crearAnularSancionMcp(
  registro: Pick<RegistroSancionesMcp, "ejecutarAnulacionMcp">,
) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, confirmacionId: number,
    sancionId: IdDe<"Sancion">, motivo: string,
  ): Promise<ResultadoAnulacionSancionMcp> => {
    exigirAnulacion(actor);
    const limpio = motivo.trim();
    if (!limpio) throw new DomainError("SAN-MOTIVO-REQUERIDO");
    return registro.ejecutarAnulacionMcp(actor, sello, confirmacionId, sancionId, limpio);
  };
}
