import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export interface OpcionAltaEmpleado {
  readonly id: string;
  readonly nombre: string;
}

export interface OpcionesAltaEmpleado {
  readonly empresaId: string;
  readonly unidades: readonly OpcionAltaEmpleado[];
  readonly categorias: readonly OpcionAltaEmpleado[];
  readonly formasPago: readonly OpcionAltaEmpleado[];
}

export function crearConsultarOpcionesAlta(lector: { opcionesAlta(actor: ContextoUsuario): Promise<OpcionesAltaEmpleado | null> }) {
  return (actor: ContextoUsuario) => {
    exigirPermiso(actor, "personal:escribir");
    return lector.opcionesAlta(actor);
  };
}
