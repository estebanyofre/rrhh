import { DomainError } from "@/domain/shared/DomainError";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

/** Formularios que seleccionan un empleado (M1.1). Cada propósito tiene su permiso, alcance y elegibilidad. */
export type PropositoBusquedaEmpleado = "faltas" | "sanciones" | "horas" | "vacaciones" | "invitacion" | "licencias" | "servicios";

export interface OpcionEmpleadoBusqueda {
  readonly id: string;
  readonly legajo: string;
  readonly apellido: string;
  readonly nombres: string;
}

export interface ResultadoBusquedaEmpleados {
  readonly resultados: readonly OpcionEmpleadoBusqueda[];
  readonly total: number;
  readonly pagina: number;
  readonly paginas: number;
}

export const TAMANO_PAGINA_BUSQUEDA_EMPLEADOS = 10;

export const PROPOSITOS_BUSQUEDA_EMPLEADO: readonly PropositoBusquedaEmpleado[] = [
  "faltas", "sanciones", "horas", "vacaciones", "invitacion", "licencias", "servicios",
];

export function esPropositoBusquedaEmpleado(valor: unknown): valor is PropositoBusquedaEmpleado {
  return typeof valor === "string"
    && (PROPOSITOS_BUSQUEDA_EMPLEADO as readonly string[]).includes(valor);
}

/**
 * Permiso del formulario antes de leer ningún legajo (RN-AUT-03). El alcance y
 * la elegibilidad de cada propósito se verifican en la consulta SQL, que es la
 * misma que ya usaba cada selector (RN-AUT-04).
 */
function exigirPermisoParaProposito(actor: ContextoUsuario, proposito: PropositoBusquedaEmpleado): void {
  switch (proposito) {
    case "faltas":
      exigirPermiso(actor, "faltas:registrar");
      return;
    case "sanciones":
      exigirPermiso(actor, "sanciones:registrar");
      return;
    case "horas":
      exigirPermiso(actor, "horas:cargar");
      return;
    case "vacaciones":
      if (!actor.permisos.has("vacaciones:solicitar") && !actor.permisos.has("vacaciones:aprobar")) {
        throw new DomainError("AUT-SIN-PERMISO", { permiso: "vacaciones:solicitar" });
      }
      return;
    case "licencias":
      exigirPermiso(actor, "licencias:cargar");
      return;
    case "servicios":
      exigirPermiso(actor, "servicios:registrar");
      return;
    case "invitacion":
      exigirPermiso(actor, "usuarios:administrar");
      if (actor.perfil !== "ADMIN" && actor.perfil !== "RRHH") {
        throw new DomainError("AUT-SIN-PERMISO", { permiso: "usuarios:administrar" });
      }
      return;
  }
}

/** UC-13/M1.1: búsqueda de un empleado para elegirlo en un formulario, con el permiso del formulario. */
export function crearBuscarEmpleadosParaSeleccion(lector: {
  buscar(actor: ContextoUsuario, proposito: PropositoBusquedaEmpleado, busqueda: string,
    pagina: number, porPagina: number): Promise<ResultadoBusquedaEmpleados>;
}) {
  return async (actor: ContextoUsuario, proposito: PropositoBusquedaEmpleado, busqueda: string, pagina = 1) => {
    exigirPermisoParaProposito(actor, proposito);
    const paginaSegura = Number.isInteger(pagina) && pagina >= 1 ? pagina : 1;
    return lector.buscar(actor, proposito, busqueda.trim(), paginaSegura, TAMANO_PAGINA_BUSQUEDA_EMPLEADOS);
  };
}
