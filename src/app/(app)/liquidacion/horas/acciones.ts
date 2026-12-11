"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EstadoHorasTrabajadas } from "@/components/liquidacion/HorasPeriodo";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

/**
 * Acciones de UC-29 v2: confirmar o corregir las horas del período con motivo
 * (RN-LIQ-30) y consultar el detalle diario. La propuesta es estimación
 * (RN-LIQ-27); el período pagado lo bloquea la persistencia (RN-LIQ-32).
 */

const esquema = z.object({
  empleado: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int()),
  anio: z.coerce.number().int().min(2000).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
  horas: z.string(),
  motivo: z.string(),
});

const MENSAJES: Record<string, string> = {
  "LIQ-MOTIVO-REQUERIDO": "El motivo de la confirmación o corrección es obligatorio.",
  "LIQ-HORAS-INVALIDAS": "Las horas deben ser un número no negativo, con hasta dos decimales.",
  "LIQ-PERIODO-PAGADO": "La planilla del período está pagada: las horas quedan congeladas.",
  "LIQ-PERIODO-INVALIDO": "El período no es válido.",
  "AUT-SIN-PERMISO": "No tenés permiso para cargar horas.",
  "AUT-FUERA-DE-ALCANCE": "El legajo está fuera de tu alcance.",
};

export async function guardarHoras(_: EstadoHorasTrabajadas, form: FormData): Promise<EstadoHorasTrabajadas> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("horas:cargar")) return { error: "No tenés permiso para cargar horas." };

  const texto = (campo: string) => (typeof form.get(campo) === "string" ? String(form.get(campo)).trim() : "");
  const entrada = esquema.safeParse(Object.fromEntries(["empleado", "anio", "mes", "horas", "motivo"]
    .map((campo) => [campo, texto(campo)] as const)));
  if (!entrada.success) return { error: "Completá empleado, período y horas válidas." };

  try {
    await liquidacion.cargarHoras(actor, idDe<"Empleado">(entrada.data.empleado),
      entrada.data.anio, entrada.data.mes, Number(entrada.data.horas), entrada.data.motivo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { error: MENSAJES[error.codigo] ?? "No se pudieron guardar las horas." };
  }
  revalidatePath("/liquidacion/horas");
  return {
    guardado: true,
    empleado: entrada.data.empleado,
    anio: entrada.data.anio,
    mes: entrada.data.mes,
  };
}

export async function detalleHoras(empleado: number, anio: number, mes: number) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("horas:cargar")) return null;
  return liquidacion.consultarDetalleHoras(actor, idDe<"Empleado">(empleado), anio, mes);
}
