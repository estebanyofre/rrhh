"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearContenedor } from "@/lib/container";
import { idDe } from "@/domain/shared/Ids";
import { fechaISOdeTexto } from "@/components/entregas/fechas";
import type { EstadoEntrega } from "@/components/entregas/FormularioEntrega";
import type { EstadoDevolucion } from "@/components/entregas/FormularioDevolucion";
import type { ComandoLineaEntrega } from "@/application/entregas/GestionarEntregas";
import { MENSAJES_EQUIPOS, mensajeEquipo, numeroDe, textoDe } from "../../../../equipos/acciones";

const esquemaLineas = z.array(z.object({
  articuloId: z.number().int().positive(),
  varianteId: z.number().int().positive().nullable(),
  depositoId: z.number().int().positive(),
  equipoId: z.number().int().positive().nullable(),
  cantidad: z.number().int().positive(),
  tipo: z.enum(["INICIAL", "RENOVACION_PROGRAMADA", "REEMPLAZO_ANTICIPADO"]),
  motivo: z.string().nullable(),
  reiniciaPlazo: z.boolean(),
})).min(1).max(50);

export async function registrarEntrega(id: number, _: EstadoEntrega, form: FormData): Promise<EstadoEntrega> {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:operar")) return { error: MENSAJES_EQUIPOS["AUT-SIN-PERMISO"] };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "El legajo no es válido." };
  const fecha = fechaISOdeTexto(textoDe(form, "fecha"));
  if (!fecha) return { error: "Ingresá una fecha válida." };
  let lineas: ComandoLineaEntrega[];
  try {
    const entrada = esquemaLineas.safeParse(JSON.parse(textoDe(form, "lineas")));
    if (!entrada.success) return { error: "Revisá las líneas de la entrega." };
    lineas = entrada.data;
  } catch {
    return { error: "No se pudieron leer las líneas de la entrega." };
  }
  try {
    await equipos.registrarEntrega(actor, {
      empleadoId: idDe<"Empleado">(id),
      fecha,
      claveIdempotencia: textoDe(form, "claveIdempotencia") || crypto.randomUUID(),
      observacion: textoDe(form, "observacion") || null,
      constanciaDocumentoId: numeroDe(form, "constanciaDocumentoId"),
      lineas,
    });
  } catch (error) {
    return { error: mensajeEquipo(error) };
  }
  revalidatePath(`/personal/empleados/${id}`);
  revalidatePath("/equipos/depositos");
  return { guardado: true };
}

/** Al guardar vuelve al legajo: la línea puede quedar sin pendiente y esta pantalla dejaría de aplicar. */
export async function registrarDevolucion(id: number, lineaId: number, _: EstadoDevolucion, form: FormData): Promise<EstadoDevolucion> {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:operar")) return { error: MENSAJES_EQUIPOS["AUT-SIN-PERMISO"] };
  const fecha = fechaISOdeTexto(textoDe(form, "fecha"));
  if (!fecha) return { error: "Ingresá una fecha válida." };
  const estado = textoDe(form, "estado");
  const cantidad = numeroDe(form, "cantidad");
  if (cantidad === null) return { error: "Indicá la cantidad devuelta." };
  if (estado !== "APTA" && estado !== "DANADA" && estado !== "PERDIDA_ROBO") {
    return { error: "Elegí el estado de lo devuelto." };
  }
  try {
    await equipos.registrarDevolucion(actor, {
      lineaId,
      fecha,
      cantidad,
      estado,
      depositoId: numeroDe(form, "depositoId"),
      motivo: textoDe(form, "motivo") || null,
    });
  } catch (error) {
    return { error: mensajeEquipo(error) };
  }
  revalidatePath(`/personal/empleados/${id}`);
  revalidatePath("/equipos/depositos");
  redirect(`/personal/empleados/${id}?vista=entregas`);
}
