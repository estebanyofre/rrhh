import type { ReciboVista } from "@/application/liquidacion/ConsultarMisRecibos";
import type { SolicitudVista } from "@/application/vacaciones/ConsultarVacacionesEmpleado";

export interface DatosInicio {
  unidades: { id: number; nombre: string }[];
  serie: { mes: string; activos: number; altas: number; bajas: number }[];
  distribucion: { id: number; nombre: string; cantidad: number }[];
  proximos: { tipo: "VACACIONES" | "CUMPLEAÑOS" | "ANIVERSARIO"; fecha: string; nombre: string }[];
  planilla: { id: number; estado: "BORRADOR" | "ENVIADA_A_FINANZAS" | "PAGADA" | null; bloqueadas: number } | null;
  faltasPendientes: number | null;
  vacacionesPendientes: number | null;
  pagoIncompleto: number[];
  saldosPendientes: number | null;
  umbral: number | null;
}

export interface IndicadoresInicio {
  serie: { mes: string; costo: number | null; ausentismo: number | null }[];
  masa: { id: number; costo: number | null }[];
}

export interface InicioPersonalVista {
  saldo: number | null;
  solicitudes: readonly SolicitudVista[];
  faltas: { id: string; titulo: string; desde: string; estado: string }[];
  recibos: ReciboVista[];
}
