import { exigirAlcanceSobreUnidad, exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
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
