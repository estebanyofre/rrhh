"use server";

import { revalidatePath } from "next/cache";
import { crearContenedor } from "@/lib/container";
import type { EstadoCatalogo } from "@/components/entregas/FormularioCatalogo";
import { DomainError } from "@/domain/shared/DomainError";
import { mensajeEquipo, MENSAJES_EQUIPOS, numeroDe, textoDe } from "../acciones";

export async function guardarArticulo(_: EstadoCatalogo, form: FormData): Promise<EstadoCatalogo> {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return { error: MENSAJES_EQUIPOS["AUT-SIN-PERMISO"] };
  const plazoTexto = textoDe(form, "renovacionMeses");
  const plazo = plazoTexto === "" ? null : Number(plazoTexto);
  const unidad = textoDe(form, "unidadMedida");
  const seguimiento = textoDe(form, "seguimiento");
  if ((unidad !== "UNIDADES" && unidad !== "PARES") || (seguimiento !== "CANTIDAD" && seguimiento !== "UNIDAD")) {
    return { error: "Revisá la unidad de medida y el seguimiento." };
  }
  try {
    await equipos.guardarArticulo(actor, {
      codigo: textoDe(form, "codigo"),
      nombre: textoDe(form, "nombre"),
      unidadMedida: unidad,
      seguimiento,
      requiereDevolucion: form.get("requiereDevolucion") === "on",
      renovacionMeses: plazo !== null && Number.isInteger(plazo) ? plazo : null,
      variantes: textoDe(form, "variantes").split(",").map((v) => v.trim()).filter(Boolean),
    });
  } catch (error) {
    return { error: mensajeEquipo(error) };
  }
  revalidatePath("/equipos/articulos");
  revalidatePath("/equipos/depositos");
  return { guardado: true };
}

/** Borrar desde la grilla: desactiva el artículo con confirmación (RN-EQU-03). */
export async function desactivarArticuloDesdeListado(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return { error: MENSAJES_EQUIPOS["AUT-SIN-PERMISO"] };
  const articuloId = numeroDe(form, "articulo");
  if (articuloId === null) return { error: "El artículo no es válido." };
  try {
    await equipos.desactivarArticulo(actor, articuloId);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { error: mensajeEquipo(error) };
  }
  revalidatePath("/equipos/articulos");
  revalidatePath("/equipos/depositos");
  return {};
}

/** Baja de equipo desde la grilla, con confirmación (UC-47). */
export async function darDeBajaEquipoDesdeListado(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return { error: MENSAJES_EQUIPOS["AUT-SIN-PERMISO"] };
  const equipoId = numeroDe(form, "equipo");
  if (equipoId === null) return { error: "El equipo no es válido." };
  try {
    await equipos.darDeBajaEquipo(actor, equipoId, textoDe(form, "motivo") || null);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { error: mensajeEquipo(error) };
  }
  revalidatePath("/equipos/articulos");
  revalidatePath("/equipos/depositos");
  return {};
}

export async function registrarEquipo(_: EstadoCatalogo, form: FormData): Promise<EstadoCatalogo> {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return { error: MENSAJES_EQUIPOS["AUT-SIN-PERMISO"] };
  const articuloId = numeroDe(form, "articuloId");
  const depositoId = numeroDe(form, "depositoId");
  if (articuloId === null || depositoId === null) return { error: "Elegí artículo y depósito." };
  const opcional = (campo: string) => textoDe(form, campo) || null;
  try {
    await equipos.registrarEquipo(actor, {
      articuloId, depositoId,
      codigoInterno: textoDe(form, "codigoInterno"),
      marca: opcional("marca"), modelo: opcional("modelo"), serie: opcional("serie"),
      imei: opcional("imei"), patente: opcional("patente"), chasis: opcional("chasis"),
    });
  } catch (error) {
    return { error: mensajeEquipo(error) };
  }
  revalidatePath("/equipos/articulos");
  return { guardado: true };
}
