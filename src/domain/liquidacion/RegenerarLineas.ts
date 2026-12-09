import { calcularLineaPlanilla } from "./CalcularLineaPlanilla";
import { conservarAjustes } from "./ConservarAjustes";

type DatosEmpleado = Omit<Parameters<typeof calcularLineaPlanilla>[0], "ajustesCentavos">;
type LineaAnterior = Parameters<typeof conservarAjustes>[0][number];

/** UC-30 y RN-LIQ-22: recalcula en memoria y conserva ajustes de quienes siguen activos. */
export function regenerarLineas(
  anteriores: readonly LineaAnterior[],
  empleados: readonly { readonly empleadoId: number; readonly datos: DatosEmpleado }[],
) {
  const ajustesPorEmpleado = conservarAjustes(anteriores, empleados.map((empleado) => empleado.empleadoId));
  const resultado = [];
  for (const [indice, empleado] of empleados.entries()) {
    const ajustes = ajustesPorEmpleado[indice]?.ajustes ?? [];
    const linea = calcularLineaPlanilla({
      ...empleado.datos,
      ajustesCentavos: ajustes.map((ajuste) => ajuste.importeCentavos),
    });
    if (linea) resultado.push({ empleadoId: empleado.empleadoId, ajustes, linea });
  }
  return resultado;
}
