import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoId } from "@/domain/shared/Ids";

export function crearRegistrarBajaEmpleado(registro: {
  registrarBaja(actor: ContextoUsuario, id: EmpleadoId, fechaEgreso: string, motivo: string): Promise<void>;
}) {
  return (actor: ContextoUsuario, id: EmpleadoId, fechaEgreso: string, motivo: string) => {
    exigirPermiso(actor, "personal:escribir");
    return registro.registrarBaja(actor, id, fechaEgreso, motivo);
  };
}
