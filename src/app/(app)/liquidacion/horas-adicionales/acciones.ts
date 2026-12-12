"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EstadoHorasAdicionales } from "@/components/liquidacion/FormularioHorasAdicionales";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { fechaISOdeTexto, minutosDeHHMM } from "./fechas";

/**
 * Acción de servidor del alta de horas adicionales (UC-42). Convierte el
 * formulario (fecha DD/MM/AAAA, tramo HH:MM) a los datos del dominio y
 * traduce los errores `HOR-*` a mensajes concretos.
 */

const esquema = z.object({
  empleado: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int()),
  fecha: z.string(),
  modo: z.enum(["MINUTOS", "TRAMO"]),
  minutos: z.string(),
  desde: z.string(),
  hasta: z.string(),
  motivo: z.string(),
});

const MENSAJES: Record<string, string> = {
  "HOR-HORA-DUPLICADA": "Esa carga ya existe para el empleado en esa fecha (no se duplica por reintento).",
  "HOR-HORA-SOLAPADA": "El tramo se solapa con otra carga de horas adicionales de la misma fecha.",
  "HOR-MINUTOS-INVALIDOS": "Los minutos adicionales deben ser entre 1 y 1440.",
  "HOR-TRAMO-INVALIDO": "El tramo no es válido: desde y hasta no pueden coincidir ni salir del día.",
  "HOR-MODO-INVALIDO": "Elegí un modo: minutos o tramo, no ambos.",
  "HOR-FECHA-INVALIDA": "Ingresá una fecha válida.",
  "HOR-MOTIVO-REQUERIDO": "El motivo es obligatorio.",
  "AUT-SIN-PERMISO": "No tenés permiso para cargar horas adicionales.",
  "AUT-FUERA-DE-ALCANCE": "El legajo está fuera de tu alcance.",
  "EMP-NO-ENCONTRADO": "El legajo no existe o no podés verlo.",
};

export async function detalleHorasAdicionales(empleado: number) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("horas:cargar")) return null;
  return liquidacion.consultarHorasAdicionales(actor, idDe<"Empleado">(empleado));
}

export async function guardarHorasAdicionales(_: EstadoHorasAdicionales, form: FormData): Promise<EstadoHorasAdicionales> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("horas:cargar")) return { error: "No tenés permiso para cargar horas adicionales." };

  const texto = (campo: string) => (typeof form.get(campo) === "string" ? String(form.get(campo)).trim() : "");
  const entrada = esquema.safeParse(Object.fromEntries(["empleado", "fecha", "modo", "minutos", "desde", "hasta", "motivo"]
    .map((campo) => [campo, texto(campo)] as const)));
  if (!entrada.success) return { error: "Completá empleado, fecha y modo de la carga." };

  const fecha = fechaISOdeTexto(entrada.data.fecha);
  if (!fecha) return { error: MENSAJES["HOR-FECHA-INVALIDA"]! };

  const modo = entrada.data.modo;
  const minutos = modo === "MINUTOS" ? Number(entrada.data.minutos) : null;
  const tramo = modo === "TRAMO"
    ? { desde: minutosDeHHMM(entrada.data.desde), hasta: minutosDeHHMM(entrada.data.hasta) }
    : null;
  if (modo === "MINUTOS" && (!Number.isInteger(minutos) || minutos! < 1 || minutos! > 1440)) {
    return { error: MENSAJES["HOR-MINUTOS-INVALIDOS"]! };
  }
  if (modo === "TRAMO" && (!Number.isInteger(tramo!.desde) || !Number.isInteger(tramo!.hasta))) {
    return { error: MENSAJES["HOR-TRAMO-INVALIDO"]! };
  }

  try {
    await liquidacion.cargarHorasAdicionales(actor, {
      empleadoId: idDe<"Empleado">(entrada.data.empleado),
      fecha, modo, minutos, tramo, motivo: entrada.data.motivo,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { error: MENSAJES[error.codigo] ?? "No se pudo guardar la carga. Revisá los datos." };
  }
  revalidatePath("/liquidacion/horas-adicionales");
  // El componente consulta el listado del legajo guardado al recibir el estado:
  // la lista vive en su estado local y la revalidación del servidor no la toca.
  return { guardado: true, empleado: entrada.data.empleado };
}
