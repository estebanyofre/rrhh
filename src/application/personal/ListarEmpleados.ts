import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export type EmpleadoEnListado = {
  readonly id: string;
  readonly legajo: string;
  readonly nombres: string;
  readonly apellido: string;
  readonly dni: string;
  readonly unidad: string | null;
  readonly categoria: string | null;
  readonly fechaIngreso: string;
  readonly fechaEgreso: string | null;
};

export interface FiltrosEmpleados {
  readonly unidadId?: string;
  readonly categoriaId?: string;
  readonly estado?: "activo" | "baja";
}

export interface OpcionesListadoEmpleados {
  readonly unidades: readonly { id: string; nombre: string }[];
  readonly categorias: readonly { id: string; nombre: string }[];
}

export function crearListarEmpleados(lector: {
  listar(actor: ContextoUsuario, busqueda: string, filtros: FiltrosEmpleados): Promise<readonly EmpleadoEnListado[]>;
}) {
  return (actor: ContextoUsuario, busqueda = "", filtros: FiltrosEmpleados = {}) => {
    exigirPermiso(actor, "personal:leer");
    return lector.listar(actor, busqueda.trim(), filtros);
  };
}

export function crearConsultarFiltrosEmpleados(lector: {
  opciones(actor: ContextoUsuario): Promise<OpcionesListadoEmpleados>;
}) {
  return (actor: ContextoUsuario) => {
    exigirPermiso(actor, "personal:leer");
    return lector.opciones(actor);
  };
}
