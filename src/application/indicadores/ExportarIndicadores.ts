import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { BloqueIndicador, FiltrosIndicadores, IndicadoresVista, ValorIndicador } from "./ConsultarIndicadores";
import { importeProtegido, metricas, valorVisible } from "./MetricasIndicadores";

export function puedeExportarIndicadores(actor: ContextoUsuario, bloque: BloqueIndicador) {
  return actor.perfil !== null && ["ADMIN", "RRHH", "FINANZAS"].includes(actor.perfil) && actor.permisos.has(`reportes:${bloque}`);
}

type Celda = string | number | null | undefined;

function escapar(valor: Celda): string {
  if (valor == null) return "";
  if (typeof valor === "number") return String(valor);
  // Se neutralizan fórmulas en nombres importados sin cambiar los valores numéricos.
  const texto = /^[\s\uFEFF]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(valor) ? `'${valor}` : valor;
  return /[",\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}

export function crearExportarIndicadores(
  consultar: (actor: ContextoUsuario, filtros: FiltrosIndicadores, bloque: BloqueIndicador) => Promise<IndicadoresVista>,
) {
  return async (actor: ContextoUsuario, filtros: FiltrosIndicadores, bloque: BloqueIndicador) => {
    if (!puedeExportarIndicadores(actor, bloque)) throw new DomainError("AUT-SIN-PERMISO");
    const datos = await consultar(actor, filtros, bloque);
    if (filtros.unidad !== null && !datos.opciones.unidades.some((unidad) => unidad.id === filtros.unidad)) {
      throw new DomainError("AUT-FUERA-DE-ALCANCE");
    }
    const vista = datos.bloques.find((b) => b.id === bloque);
    if (!vista) throw new DomainError("AUT-SIN-PERMISO");
    const filas: Celda[][] = [
      ["bloque", "periodo", "desde", "hasta_exclusivo", "unidad_id", "categoria_id",
        "forma_pago_id", "nivel_sancion_id", "tipo_falta_id", "corte", "grupo", "indicador", "valor", "importe_oculto"],
    ];
    const cortes: [string, ValorIndicador[]][] = [
      ["resumen", [vista.resumen]],
      ["resumen anterior", vista.anterior ? [vista.anterior] : []],
      ["tendencia", vista.tendencia],
      ["unidad", vista.unidades],
      ["categoría", vista.categorias ?? []],
    ];
    for (const [corte, grupos] of cortes) {
      for (const grupo of grupos) {
        for (const [i, metrica] of metricas[bloque].slice(0, grupo.valores.length).entries()) {
          filas.push([bloque, filtros.periodo, filtros.desde, filtros.hastaExclusivo, filtros.unidad, filtros.categoria,
            filtros.formaPago, filtros.nivel, filtros.tipo, corte, grupo.grupo, metrica.nombre,
            valorVisible(grupo, metrica, i), importeProtegido(grupo, metrica) ? "sí" : ""]);
        }
      }
    }
    return `\uFEFF${filas.map((fila) => fila.map(escapar).join(",")).join("\r\n")}\r\n`;
  };
}
