export interface PlanillaVista {
  periodoId: number;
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
  lineas: {
    id: number; empleadoId: number; nombre: string; legajo: string; unidadId: number; unidad: string; categoria: string | null;
    rd: number; mt: number; neto: number | null; netoRd: number | null; monotributo: number | null;
    bruta: number | null; faltas: number | null; aportes: number | null;
    contribuciones: number | null; ajustes: number; costo: number | null;
    estado: string; alertas: string[];
    detalles: { id: number; tipo: string; descripcion: string; importe: number }[];
  }[];
}

export interface ExportacionPlanilla {
  planilla: PlanillaVista;
  pagos: { lineaId: number; cbu: string | null; alias: string | null }[] | null;
}
