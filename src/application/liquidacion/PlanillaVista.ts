export interface PropuestaPresentismoVista {
  estado: "PENDIENTE" | "APLICADO" | "DESCARTADO";
  forma: "FIJO" | "PORCENTAJE";
  base: "SALARIO_BASICO" | "BRUTO_SIN_FALTAS";
  tasa: number | null;
  montoCentavos: number | null;
  vigenciaUsada: string;
  /** TK-67: opcionales para las propuestas guardadas antes de ese ticket. */
  efecto?: "PERDIDA_TOTAL" | "PRORRATEO";
  prorrateoPor?: "DIAS" | "HORAS";
  criterio?: "ANTERIOR" | "CONFIRMADO";
  faltasInjustificadas: number;
  faltasJustificadas: number;
  faltasPendientes?: number;
  diasProgramados: number;
  diasTrabajados: number;
  minutosProgramados?: number;
  minutosTrabajados?: number;
  incidenciasMinutos?: number;
  datosInsuficientes?: boolean;
  importeLlenoCentavos?: number;
  importeAplicadoCentavos?: number | null;
  importeCentavos: number;
  avisado: boolean;
}

export interface PlanillaVista {
  periodoId: number;
  /** M4.2 · UC-46: el id de la planilla para decidir el presentismo. */
  planillaId: number | null;
  anio: number;
  mes: number;
  estado: "BORRADOR" | "ENVIADA_A_FINANZAS" | "PAGADA" | null;
  motivoDevolucion: string | null;
  pagadaEn: string | null;
  neto: number | null;
  netoRd: number | null;
  monotributo: number | null;
  costo: number | null;
  empleados: number;
  bloqueadas: number;
  advertencias: number;
  presentismosPendientes: number;
  lineas: {
    id: number; empleadoId: number; nombre: string; legajo: string; unidadId: number; unidad: string; categoria: string | null;
    rd: number; mt: number; neto: number | null; netoRd: number | null; monotributo: number | null;
    bruta: number | null; faltas: number | null; aportes: number | null;
    contribuciones: number | null; ajustes: number; costo: number | null;
    estado: string; alertas: string[];
    presentismo: PropuestaPresentismoVista | null;
    detalles: { id: number; tipo: string; descripcion: string; importe: number;
      base: number | null; tasa: number | null; etapa: string | null; reglaBase: string | null;
      forma: string | null; vigenciaUsada: string | null; orden: number }[];
  }[];
}

export interface ExportacionPlanilla {
  planilla: PlanillaVista;
  pagos: { lineaId: number; cbu: string | null; alias: string | null }[] | null;
}
