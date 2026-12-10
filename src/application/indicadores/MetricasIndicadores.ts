import type { BloqueIndicador, ValorIndicador } from "./ConsultarIndicadores";

export type Metrica = { nombre: string; descripcion: string; formato?: "dinero" | "porcentaje" };
export const metricas: Record<BloqueIndicador, Metrica[]> = {
  sueldos: [
    { nombre: "Empleados", descripcion: "Empleados distintos con una línea pagada en el grupo." },
    { nombre: "Costo laboral", descripcion: "Base de cálculo más contribuciones y ajustes.", formato: "dinero" },
    { nombre: "Neto a pagar", descripcion: "Neto en relación de dependencia más parte monotributista.", formato: "dinero" },
    { nombre: "Aportes", descripcion: "Importes descontados de la parte en relación de dependencia.", formato: "dinero" },
    { nombre: "Contribuciones", descripcion: "Importes a cargo de la empresa.", formato: "dinero" },
    { nombre: "Monotributo", descripcion: "Importe liquidado como parte monotributista.", formato: "dinero" },
    { nombre: "Sueldo medio", descripcion: "Promedio del neto de las líneas pagadas.", formato: "dinero" },
    { nombre: "Sueldo mediano", descripcion: "Mediana del neto de las líneas pagadas.", formato: "dinero" },
  ],
  disciplina: [
    { nombre: "Ausentismo", descripcion: "Días de falta divididos por días de trabajo esperados.", formato: "porcentaje" },
    { nombre: "Faltas", descripcion: "Cantidad de faltas por mes de inicio." },
    { nombre: "Días de falta", descripcion: "Cantidad de días corridos de esas faltas." },
    { nombre: "Justificadas", descripcion: "Porcentaje de faltas con justificación aprobada.", formato: "porcentaje" },
    { nombre: "Sanciones aplicadas", descripcion: "Cantidad por fecha de aplicación, incluidas las vencidas." },
    { nombre: "Índice de riesgo actual", descripcion: "Peso de sanciones vigentes dividido por empleados activos." },
    { nombre: "Sanciones vigentes", descripcion: "Sanciones que siguen vigentes hoy." },
    { nombre: "Empleados en riesgo", descripcion: "Empleados que alcanzan el umbral de sanciones vigentes." },
  ],
  vacaciones: [
    { nombre: "Días pendientes", descripcion: "Días que corresponden menos días aprobados." },
    { nombre: "Días programados a 90 días", descripcion: "Días aprobados dentro de los próximos 90 días, incluido hoy." },
    { nombre: "Solicitudes sin aprobar", descripcion: "Solicitudes que todavía están pendientes de decisión." },
  ],
};

export function importeProtegido(fila: ValorIndicador, metrica: Metrica) {
  return fila.protegido === true && metrica.formato === "dinero";
}

export function valorVisible(fila: ValorIndicador, metrica: Metrica, i: number) {
  return importeProtegido(fila, metrica) ? null : fila.valores[i];
}
