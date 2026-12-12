import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import {
  validarConfiguracionHorasExtraCategoria,
  type ConfiguracionHorasExtraCategoria,
} from "@/domain/liquidacion/HorasExtraCategoria";
import type { IdDe } from "@/domain/shared/Ids";

export type { ConfiguracionHorasExtraCategoria };

/**
 * TK-67: el historial de configuraciones de horas extra de una categoría.
 * `vigenteHasta` nulo es la configuración abierta; el cálculo consume la
 * vigente en una fecha con `configuracionHorasExtraVigenteEn` (dominio) o
 * con `private.hora_extra_categoria_vigente(categoria, fecha)` (SQL).
 */
export interface HorasExtraCategoriaVista extends ConfiguracionHorasExtraCategoria {
  readonly id: number;
  readonly vigenteHasta: string | null;
  readonly activo: boolean;
}

export interface RegistroHorasExtraCategoria {
  guardar(actor: ContextoUsuario, datos: ConfiguracionHorasExtraCategoria): Promise<void>;
  consultarHistorial(
    actor: ContextoUsuario,
    categoriaId: IdDe<"Categoria">,
  ): Promise<readonly HorasExtraCategoriaVista[]>;
}

/** TK-67: configura el criterio de horas extra por categoría con vigencia e historial. */
export function crearConfigurarHorasExtraCategoria(
  registro: Pick<RegistroHorasExtraCategoria, "guardar">,
) {
  return async (
    actor: ContextoUsuario,
    datos: ConfiguracionHorasExtraCategoria,
  ): Promise<void> => {
    exigirPermiso(actor, "categorias:administrar");
    const validada = validarConfiguracionHorasExtraCategoria(datos);
    await registro.guardar(actor, validada);
  };
}

/** TK-67: consulta el historial de configuraciones de una categoría. */
export function crearConsultarHorasExtraCategoria(
  registro: Pick<RegistroHorasExtraCategoria, "consultarHistorial">,
) {
  return async (actor: ContextoUsuario, categoriaId: IdDe<"Categoria">) => {
    exigirPermiso(actor, "categorias:administrar");
    return registro.consultarHistorial(actor, categoriaId);
  };
}
