import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { evaluarCobertura, type AdvertenciaCobertura } from "@/domain/vacaciones/CoberturaVacacional";
import { validarGrupoCobertura } from "@/domain/vacaciones/CoberturaVacacional";
import { calcularJornadasProgramadas } from "@/domain/personal/JornadasProgramadas";
import { idDe, type EmpresaId, type EmpleadoId, type IdDe } from "@/domain/shared/Ids";

/**
 * UC-44 (M3.1 · RN-VAC-13 y RN-VAC-16): gestionar los grupos de cobertura de
 * vacaciones. Permiso `vacaciones:administrar` (Admin y RRHH); la membresía
 * es manual, nunca inferida de la categoría. Cada alta, edición o baja queda
 * auditada. Al activar o cambiar una regla se consultan los conflictos
 * preexistentes con vacaciones aprobadas, sin modificar solicitudes.
 */

export interface GrupoCoberturaParaGuardar {
  readonly empresaId: EmpresaId;
  /** Nulo para un grupo nuevo; presente para editar uno existente. */
  readonly grupoId: number | null;
  readonly nombre: string;
  readonly minimo: number;
  readonly activo: boolean;
  readonly integrantes: readonly EmpleadoId[];
}

export interface GrupoCoberturaVista {
  readonly grupoId: number;
  readonly nombre: string;
  readonly minimo: number;
  readonly activo: boolean;
  readonly integrantes: readonly {
    readonly empleadoId: number;
    readonly legajo: string;
    readonly nombreCompleto: string;
  }[];
}

export interface RegistroGruposCobertura {
  guardar(actor: ContextoUsuario, datos: GrupoCoberturaParaGuardar): Promise<void>;
  desactivar(actor: ContextoUsuario, grupoId: number): Promise<void>;
  consultar(actor: ContextoUsuario, empresaId: EmpresaId): Promise<readonly GrupoCoberturaVista[]>;
  /** Datos crudos para calcular conflictos preexistentes (RN-VAC-16). */
  datosConflictos(actor: ContextoUsuario, empresaId: EmpresaId, desde: string, hasta: string):
    Promise<readonly { grupo: { grupoId: number; nombre: string; minimo: number;
      integrantes: readonly { empleadoId: number; fechaIngreso: string; fechaEgreso: string | null }[] };
      aprobadas: readonly { empleadoId: number; fechaDesde: string; fechaHasta: string }[] }[]>;
  horariosDeEmpleado(actor: ContextoUsuario, empleadoId: EmpleadoId):
    Promise<readonly import("@/domain/personal/Horario").VigenciaHorario[]>;
}

export function crearGuardarGrupoCobertura(registro: Pick<RegistroGruposCobertura, "guardar">) {
  return async (actor: ContextoUsuario, datos: GrupoCoberturaParaGuardar): Promise<void> => {
    exigirPermiso(actor, "vacaciones:administrar");
    // RN-VAC-13: valida nombre, cobertura mínima e integrantes sin duplicar.
    validarGrupoCobertura({ nombre: datos.nombre, minimo: datos.minimo, integrantes: datos.integrantes });
    await registro.guardar(actor, datos);
  };
}

export function crearConsultarGruposCobertura(registro: Pick<RegistroGruposCobertura, "consultar">) {
  return async (actor: ContextoUsuario, empresaId: EmpresaId) => {
    exigirPermiso(actor, "vacaciones:administrar");
    return registro.consultar(actor, empresaId);
  };
}

export function crearDesactivarGrupoCobertura(registro: Pick<RegistroGruposCobertura, "desactivar">) {
  return async (actor: ContextoUsuario, grupoId: number): Promise<void> => {
    exigirPermiso(actor, "vacaciones:administrar");
    await registro.desactivar(actor, grupoId);
  };
}

export interface ConflictoCobertura extends AdvertenciaCobertura {
  readonly grupoId: number;
}

/**
 * RN-VAC-16: conflictos preexistentes al activar o cambiar una regla, para el
 * rango pedido. Se calculan con vacaciones aprobadas de los integrantes y las
 * jornadas programadas de M2.1; no modifican solicitudes aprobadas.
 */
export function crearConsultarConflictosCobertura(lector: Pick<RegistroGruposCobertura, "datosConflictos" | "horariosDeEmpleado">) {
  return async (
    actor: ContextoUsuario, empresaId: EmpresaId, desde: string, hasta: string,
  ): Promise<readonly ConflictoCobertura[]> => {
    exigirPermiso(actor, "vacaciones:administrar");
    const bloques = await lector.datosConflictos(actor, empresaId, desde, hasta);
    const conflictos: ConflictoCobertura[] = [];
    for (const bloque of bloques) {
      // Un grupo sin integrantes (por bajas) no puede advertir cobertura.
      if (bloque.grupo.integrantes.length === 0) continue;
      const jornadasPorIntegrante: { empleadoId: EmpleadoId; fechas: string[] }[] = [];
      for (const integrante of bloque.grupo.integrantes) {
        const empleadoId = idDe<"Empleado">(integrante.empleadoId);
        const vigencias = await lector.horariosDeEmpleado(actor, empleadoId);
        const fechas = calcularJornadasProgramadas({
          horarios: vigencias,
          fechaIngreso: integrante.fechaIngreso,
          fechaEgreso: integrante.fechaEgreso,
          desde,
          hasta,
        }).filter((jornada) => jornada.minutos > 0).map((jornada) => jornada.fecha);
        jornadasPorIntegrante.push({ empleadoId, fechas });
      }
      const evaluada = evaluarCobertura({
        grupo: { nombre: bloque.grupo.nombre, minimo: bloque.grupo.minimo,
          integrantes: bloque.grupo.integrantes.map((integrante) => idDe<"Empleado">(integrante.empleadoId)) },
        desde,
        hasta,
        jornadasPorIntegrante,
        aprobadas: bloque.aprobadas.map((rango) => ({
          empleadoId: idDe<"Empleado">(rango.empleadoId),
          fechaDesde: rango.fechaDesde,
          fechaHasta: rango.fechaHasta,
        })),
        pendientes: [],
        // RN-VAC-16: acá no hay solicitud en evaluación; el solicitante queda
        // fuera del grupo para que solo cuenten las vacaciones aprobadas.
        solicitante: idDe<"Empleado">(0),
      });
      if (evaluada.fechasBajoMinimo.length > 0) {
        conflictos.push({ grupoId: bloque.grupo.grupoId, ...evaluada });
      }
    }
    return conflictos;
  };
}
