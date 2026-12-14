import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { EmpleadoId } from "@/domain/shared/Ids";
import type { EmpleadoEnListado } from "./ListarEmpleados";

export type EventoLegajo = {
  readonly id: string;
  readonly tipo: "UNIDAD" | "CATEGORIA" | "LABORAL";
  readonly nombre: string;
  readonly desde: string;
  readonly hasta: string | null;
};

export type LegajoDetalle = EmpleadoEnListado & {
  readonly historia: readonly EventoLegajo[];
  /** TK-49 · UC-13: contacto del legajo, para la pestaña Datos. */
  readonly telefono: string | null;
  /** TK-70 · RN-LAB-03: régimen laboral vigente; null = advertencia visible. */
  readonly regimenLaboral: string | null;
  /** TK-75 · RN-MIX-04: forma de pago predeterminada y su parte monotributista. */
  readonly formaPago: string | null;
  readonly porcentajeMt: number | null;
  /** TK-75 · RN-MIX-01: ¿hay validación de servicio independiente vigente hoy? */
  readonly servicioValidado: boolean;
  /** TK-77 · RN-LEG-03/04: registración ante ARCA y fin del período de prueba. */
  readonly registracionEstado: string;
  readonly registracionConstancia: string | null;
  readonly finPrueba: string | null;
  /** TK-77 · RN-LEG-01: días de vínculos anteriores computables hoy (art. 18). */
  readonly antiguedadReconocidaDias: number;
};

export function crearConsultarLegajo(lector: {
  consultar(actor: ContextoUsuario, id: EmpleadoId, historiaCompleta?: boolean): Promise<LegajoDetalle | null>;
}) {
  return (actor: ContextoUsuario, id: EmpleadoId, historiaCompleta?: boolean) => {
    exigirPermiso(actor, "personal:leer");
    return lector.consultar(actor, id, historiaCompleta);
  };
}
