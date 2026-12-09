import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoId } from "@/domain/shared/Ids";
import type { EmpleadoEnListado } from "./ListarEmpleados";

export type EventoLegajo = {
  readonly id: string;
  readonly tipo: "UNIDAD" | "CATEGORIA";
  readonly nombre: string;
  readonly desde: string;
  readonly hasta: string | null;
};

export type LegajoDetalle = EmpleadoEnListado & { readonly historia: readonly EventoLegajo[] };

export function crearConsultarLegajo(lector: {
  consultar(actor: ContextoUsuario, id: EmpleadoId, historiaCompleta?: boolean): Promise<LegajoDetalle | null>;
}) {
  return (actor: ContextoUsuario, id: EmpleadoId, historiaCompleta?: boolean) => {
    exigirPermiso(actor, "personal:leer");
    return lector.consultar(actor, id, historiaCompleta);
  };
}
