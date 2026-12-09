interface AjusteManual {
  readonly descripcion: string;
  readonly importeCentavos: number;
}

interface AjustesEmpleado {
  readonly empleadoId: number;
  readonly ajustes: readonly AjusteManual[];
}

/** RN-LIQ-22: copia los ajustes manuales de los empleados que siguen en la planilla. */
export function conservarAjustes(anteriores: readonly AjustesEmpleado[], empleadosActuales: readonly number[]) {
  const porEmpleado = new Map<number, readonly AjusteManual[]>();
  for (const linea of anteriores) {
    if (porEmpleado.has(linea.empleadoId)) throw new RangeError("Hay líneas anteriores duplicadas.");
    porEmpleado.set(linea.empleadoId, linea.ajustes);
  }
  if (new Set(empleadosActuales).size !== empleadosActuales.length) {
    throw new RangeError("Hay empleados duplicados en la nueva planilla.");
  }
  return empleadosActuales.map((empleadoId) => ({
    empleadoId,
    ajustes: (porEmpleado.get(empleadoId) ?? []).map((ajuste) => ({ ...ajuste })),
  }));
}
