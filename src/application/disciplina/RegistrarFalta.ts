import { validarFechasFalta } from "@/domain/disciplina/FechasFalta";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";
import { exigirPermiso } from "../shared/Autorizacion";
import type { ContextoUsuario } from "../shared/ContextoUsuario";
import type { SelloEscrituraMcp } from "../shared/EscrituraMcp";

export interface DatosRegistroFalta {
  readonly empleadoId: EmpleadoId;
  readonly tipoFaltaId: IdDe<"TipoFalta">;
  readonly desde: string;
  readonly hasta: string;
}

export interface ResultadoRegistroFaltaMcp {
  readonly id: number;
  readonly empleadoId: EmpleadoId;
  readonly tipoFaltaId: IdDe<"TipoFalta">;
  readonly desde: string;
  readonly hasta: string;
  readonly repetida: boolean;
}

export function crearRegistrarFaltaMcp(registro: {
  guardarMcp(
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosRegistroFalta,
  ): Promise<ResultadoRegistroFaltaMcp>;
}, hoy: () => string) {
  return async (
    actor: ContextoUsuario, sello: SelloEscrituraMcp, datos: DatosRegistroFalta,
  ): Promise<ResultadoRegistroFaltaMcp> => {
    exigirPermiso(actor, "faltas:registrar");
    validarFechasFalta(datos.desde, datos.hasta, hoy());
    return registro.guardarMcp(actor, sello, datos);
  };
}

export function crearRegistrarFalta(registro: {
  guardar(actor: ContextoUsuario, datos: DatosRegistroFalta): Promise<void>;
}, hoy: () => string) {
  return async (actor: ContextoUsuario, datos: DatosRegistroFalta): Promise<void> => {
    exigirPermiso(actor, "faltas:registrar");
    validarFechasFalta(datos.desde, datos.hasta, hoy());
    await registro.guardar(actor, datos);
  };
}
