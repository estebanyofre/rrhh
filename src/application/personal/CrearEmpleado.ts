import { exigirAlcanceSobreUnidad, exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId, EmpresaId, IdDe, UnidadNegocioId } from "@/domain/shared/Ids";
import { validarDocumentosEmpleado, type DatosOpcionalesEmpleado } from "./DatosOpcionalesEmpleado";

export interface AltaEmpleado extends DatosOpcionalesEmpleado {
  readonly empresaId: EmpresaId;
  readonly unidadId: UnidadNegocioId;
  readonly categoriaId: IdDe<"Categoria">;
  readonly formaPagoId: IdDe<"FormaPago">;
  readonly dni: string;
  readonly nombres: string;
  readonly apellido: string;
  readonly fechaIngreso: string;
}

export interface RegistroEmpleados {
  registrarConAsignaciones(actor: ContextoUsuario, datos: AltaEmpleado): Promise<EmpleadoId>;
}

export function crearAltaEmpleado(registro: RegistroEmpleados) {
  return async (actor: ContextoUsuario, datos: AltaEmpleado) => {
    exigirPermiso(actor, "personal:escribir");
    exigirAlcanceSobreUnidad(actor, datos.unidadId);
    validarDocumentosEmpleado(datos);
    return registro.registrarConAsignaciones(actor, datos);
  };
}

export interface ResultadoAltaEmpleadoMcp {
  readonly empleadoId: EmpleadoId;
  readonly repetida: boolean;
}

export interface RegistroEmpleadosMcp {
  crearMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: AltaEmpleado,
  ): Promise<ResultadoAltaEmpleadoMcp>;
}

/** TK-89 · UC-06 por MCP: la empresa siempre es la activa del actor/conexión. */
export function crearAltaEmpleadoMcp(registro: RegistroEmpleadosMcp) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp,
    datos: Omit<AltaEmpleado, "empresaId">,
  ): Promise<ResultadoAltaEmpleadoMcp> => {
    exigirPermiso(actor, "personal:escribir");
    exigirAlcanceSobreUnidad(actor, datos.unidadId);
    validarDocumentosEmpleado(datos);
    if (actor.empresaId === null) throw new DomainError("AUT-SIN-EMPRESA", { usuarioId: actor.id });
    return registro.crearMcp(actor, sello, { ...datos, empresaId: actor.empresaId });
  };
}
