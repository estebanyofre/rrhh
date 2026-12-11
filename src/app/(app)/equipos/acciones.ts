import { DomainError } from "@/domain/shared/DomainError";

export const MENSAJES_EQUIPOS: Record<string, string> = {
  "AUT-SIN-PERMISO": "No tenés permiso para esta acción.",
  "AUT-FUERA-DE-ALCANCE": "El legajo está fuera de tu alcance.",
  "EQU-CODIGO-DUPLICADO": "Ya existe un registro con ese código interno.",
  "EQU-DATOS-INCOMPLETOS": "Completá código y nombre.",
  "EQU-PLAZO-INVALIDO": "El plazo de renovación debe ser de 1 a 120 meses.",
  "EQU-ARTICULO-INEXISTENTE": "El artículo no existe o está inactivo.",
  "EQU-DEPOSITO-INEXISTENTE": "El depósito no existe o está inactivo.",
  "EQU-DEPOSITO-REQUERIDO": "Indicá el depósito de recepción.",
  "EQU-SEGUIMIENTO-INVALIDO": "El seguimiento del artículo no corresponde a esta operación.",
  "EQU-STOCK-INSUFICIENTE": "Stock insuficiente en ese depósito para esa variante.",
  "EQU-CANTIDAD-INVALIDA": "La cantidad debe ser positiva (en ajustes, distinta de cero).",
  "EQU-MOTIVO-REQUERIDO": "El ajuste requiere un motivo.",
  "EQU-TRASLADO-MISMO-DEPOSITO": "El traslado necesita dos depósitos distintos.",
  "EQU-ENTREGA-POST-EGRESO": "No se pueden registrar entregas después del egreso.",
  "EQU-ENTREGA-PRE-INGRESO": "La entrega no puede ser anterior al ingreso.",
  "EQU-REEMPLAZO-SIN-MOTIVO": "El reemplazo anticipado requiere un motivo.",
  "EQU-SIN-LINEAS": "La entrega necesita al menos una línea.",
  "EQU-EQUIPO-INVALIDO": "Indicá el equipo de la línea.",
  "EQU-EQUIPO-NO-DISPONIBLE": "El equipo no está disponible para asignar.",
  "EQU-EQUIPO-EN-OTRO-DEPOSITO": "El equipo está en otro depósito.",
  "EQU-EQUIPO-INEXISTENTE": "El equipo no existe.",
  "EQU-EQUIPO-ASIGNADO": "El equipo está asignado: primero registrá su devolución.",
  "EQU-VARIANTE-INVALIDA": "La variante no corresponde al artículo.",
  "EQU-CONSTANCIA-INVALIDA": "La constancia no pertenece a este legajo.",
  "EQU-LINEA-INEXISTENTE": "La línea de entrega no existe.",
  "EQU-DEVOLUCION-EXCEDIDA": "La devolución supera el pendiente de la línea.",
  "EQU-FECHA-INVALIDA": "La fecha no es válida para esta operación.",
  "EMP-NO-ENCONTRADO": "El legajo no existe o no podés verlo.",
};

export function mensajeEquipo(error: unknown): string {
  if (!(error instanceof DomainError)) throw error;
  return MENSAJES_EQUIPOS[error.codigo] ?? "No se pudo guardar. Revisá los datos.";
}

export function numeroDe(form: FormData, campo: string): number | null {
  const valor = form.get(campo);
  if (typeof valor !== "string" || valor.trim() === "") return null;
  const numero = Number(valor);
  return Number.isInteger(numero) ? numero : null;
}

export function textoDe(form: FormData, campo: string): string {
  const valor = form.get(campo);
  return typeof valor === "string" ? valor.trim() : "";
}
