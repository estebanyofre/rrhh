import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "@/application/shared/EscrituraMcp";
import {
  validarVigenciaHorario,
  type ExcepcionHorario,
  type ReglaMensual,
  type ReglaSemanal,
} from "@/domain/personal/Horario";
import type { EmpleadoId } from "@/domain/shared/Ids";

/**
 * UC-41: configurar el horario de un empleado. Guardar crea una nueva
 * vigencia abierta; la transacción cierra la anterior el día previo
 * (RN-HOR-01). Los legajos existentes no reciben un horario supuesto: sin
 * esta operación quedan "Sin horario configurado" y conservan la carga manual
 * de horas (RN-HOR-09).
 *
 * El permiso `personal:escribir` lo tienen Admin y RRHH, cuyo alcance siempre
 * es toda la empresa; el alcance de un legajo fuera de la unidad la refuerza
 * RLS en la base.
 */
export type DatosHorarioNuevo = {
  readonly vigenteDesde: string;
  readonly semanasCiclo: number;
  readonly reglasSemanales: readonly ReglaSemanal[];
  readonly reglasMensuales: readonly ReglaMensual[];
  readonly excepciones: readonly ExcepcionHorario[];
  readonly motivo?: string;
};

export interface RegistroHorarioLegajo {
  guardar(actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosHorarioNuevo): Promise<void>;
}

export interface ResultadoHorarioMcp {
  readonly horarioId: number;
  readonly empleadoId: EmpleadoId;
  readonly vigenteDesde: string;
  readonly semanasCiclo: number;
  readonly repetida: boolean;
}

export interface RegistroHorarioLegajoMcp {
  guardarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, datos: DatosHorarioNuevo,
  ): Promise<ResultadoHorarioMcp>;
}

/** TK-89 · UC-41 por MCP. */
export function crearConfigurarHorarioMcp(registro: RegistroHorarioLegajoMcp) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, empleadoId: EmpleadoId, datos: DatosHorarioNuevo,
  ): Promise<ResultadoHorarioMcp> => {
    exigirPermiso(actor, "personal:escribir");
    validarVigenciaHorario({
      vigenteDesde: datos.vigenteDesde,
      vigenteHasta: null,
      semanasCiclo: datos.semanasCiclo,
      reglasSemanales: datos.reglasSemanales,
      reglasMensuales: datos.reglasMensuales,
      excepciones: datos.excepciones,
    });
    return registro.guardarMcp(actor, sello, empleadoId, datos);
  };
}

export function crearConfigurarHorario(registro: RegistroHorarioLegajo) {
  return async (actor: ContextoUsuario, empleadoId: EmpleadoId, datos: DatosHorarioNuevo): Promise<void> => {
    exigirPermiso(actor, "personal:escribir");
    // Valida reglas, tramos y excepciones antes de tocar la base; lanza HOR-*.
    validarVigenciaHorario({
      vigenteDesde: datos.vigenteDesde,
      vigenteHasta: null,
      semanasCiclo: datos.semanasCiclo,
      reglasSemanales: datos.reglasSemanales,
      reglasMensuales: datos.reglasMensuales,
      excepciones: datos.excepciones,
    });
    await registro.guardar(actor, empleadoId, datos);
  };
}
