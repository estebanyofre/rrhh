import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpresaId } from "@/domain/shared/Ids";
import { validarRecargoHoras, type RecargoHorasNuevo } from "@/domain/liquidacion/RecargosHoras";

/**
 * UC-43 (M2.3): configurar los recargos de horas por tipo de día con vigencia
 * (RN-LIQ-26). Permisos: `conceptos:administrar` para guardar (Finanzas y
 * RRHH, como las demás tasas; valores iniciales del art. 201 LCT 20.744 con
 * advertencia de validación del contador); consultar alcanza con
 * `horas:cargar` porque la propuesta los usa.
 */

export interface RegistroRecargosHoras {
  guardar(actor: ContextoUsuario, datos: RecargoHorasNuevo): Promise<void>;
  consultar(actor: ContextoUsuario, empresaId: EmpresaId): Promise<readonly RecargoHorasNuevo[]>;
}

export function crearGuardarRecargo(registro: Pick<RegistroRecargosHoras, "guardar">) {
  return async (actor: ContextoUsuario, datos: RecargoHorasNuevo): Promise<void> => {
    exigirPermiso(actor, "conceptos:administrar");
    const validado = validarRecargoHoras(datos);
    await registro.guardar(actor, validado);
  };
}

export function crearConsultarRecargos(registro: Pick<RegistroRecargosHoras, "consultar">) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId): Promise<readonly RecargoHorasNuevo[]> => {
    if (!actor.permisos.has("conceptos:administrar") && !actor.permisos.has("horas:cargar")) {
      exigirPermiso(actor, "conceptos:administrar");
    }
    return registro.consultar(actor, empresaId);
  };
}
