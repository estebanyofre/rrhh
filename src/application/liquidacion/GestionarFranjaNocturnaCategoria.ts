import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import {
  validarConfiguracionFranjaNocturnaCategoria,
  type ConfiguracionFranjaNocturnaCategoria,
} from "@/domain/liquidacion/FranjaNocturnaCategoria";
import type { IdDe } from "@/domain/shared/Ids";

export type { ConfiguracionFranjaNocturnaCategoria };

/**
 * TK-68 · UC-77 · RN-LIQ-49: el historial de configuraciones de franja
 * nocturna de una categoría. `vigenteHasta` nulo es la configuración
 * abierta; el cálculo consume la vigente en una fecha con
 * `configuracionFranjaNocturnaVigenteEn` (dominio) o con
 * `private.franja_nocturna_categoria_vigente(categoria, fecha)` (SQL).
 * Sin fila vigente rige la franja legal por defecto (21:00–06:00).
 */
export interface FranjaNocturnaCategoriaVista extends ConfiguracionFranjaNocturnaCategoria {
  readonly id: number;
  readonly vigenteHasta: string | null;
  readonly activo: boolean;
}

export interface RegistroFranjaNocturnaCategoria {
  guardar(actor: ContextoUsuario, datos: ConfiguracionFranjaNocturnaCategoria): Promise<void>;
  consultarHistorial(
    actor: ContextoUsuario,
    categoriaId: IdDe<"Categoria">,
  ): Promise<readonly FranjaNocturnaCategoriaVista[]>;
}

/** TK-68 · UC-77: configura la franja nocturna por categoría con vigencia e historial. */
export function crearConfigurarFranjaNocturnaCategoria(
  registro: Pick<RegistroFranjaNocturnaCategoria, "guardar">,
) {
  return async (
    actor: ContextoUsuario,
    datos: ConfiguracionFranjaNocturnaCategoria,
  ): Promise<void> => {
    exigirPermiso(actor, "categorias:administrar");
    const validada = validarConfiguracionFranjaNocturnaCategoria(datos);
    await registro.guardar(actor, validada);
  };
}

/** TK-68 · UC-77: consulta el historial de franjas nocturnas de una categoría. */
export function crearConsultarFranjaNocturnaCategoria(
  registro: Pick<RegistroFranjaNocturnaCategoria, "consultarHistorial">,
) {
  return async (actor: ContextoUsuario, categoriaId: IdDe<"Categoria">) => {
    exigirPermiso(actor, "categorias:administrar");
    return registro.consultarHistorial(actor, categoriaId);
  };
}
