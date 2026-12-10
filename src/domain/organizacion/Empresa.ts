import type { EmpresaId } from "@/domain/shared/Ids";

/** La única empresa del sistema. Guarda los parámetros del negocio. */
export interface Empresa {
  readonly id: EmpresaId;
  readonly nombre: string;
  readonly razonSocial: string | null;
  readonly cuit: string | null;
  /** Nombre comercial con el que se presenta, si difiere de la razón social. */
  readonly nombreFantasia: string | null;
  /** Ruta del logo en Storage, si se cargó uno. */
  readonly logoPath: string | null;
  /** Días que se toman como mes completo al prorratear. Por defecto 30. */
  readonly baseDiasMes: number;
  /** Mínimo de empleados de un grupo para mostrar importes en indicadores. */
  readonly umbralGrupoKpi: number;
  /** Sanciones vigentes a partir de las cuales un empleado está en riesgo. */
  readonly umbralSancionesRiesgo: number;
}
