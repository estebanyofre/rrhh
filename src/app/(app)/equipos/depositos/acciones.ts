"use server";

import { revalidatePath } from "next/cache";
import { crearContenedor } from "@/lib/container";
import { fechaISOdeTexto, hoyTexto } from "@/components/entregas/fechas";
import type { EstadoCatalogo } from "@/components/entregas/FormularioCatalogo";
import type { EstadoStock } from "@/components/entregas/FormularioStock";
import { DomainError } from "@/domain/shared/DomainError";
import { mensajeEquipo, MENSAJES_EQUIPOS, numeroDe, textoDe } from "../acciones";

export async function crearDeposito(_: EstadoCatalogo, form: FormData): Promise<EstadoCatalogo> {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor) return { error: MENSAJES_EQUIPOS["AUT-SIN-PERMISO"] };
  try {
    await equipos.registrarDeposito(actor, { codigo: textoDe(form, "codigo"), nombre: textoDe(form, "nombre") });
  } catch (error) {
    return { error: mensajeEquipo(error) };
  }
  revalidatePath("/equipos/depositos");
  return { guardado: true };
}

export async function desactivarDeposito(depositoId: number): Promise<void> {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:administrar")) return;
  try {
    await equipos.desactivarDeposito(actor, depositoId);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
  }
  revalidatePath("/equipos/depositos");
}

export async function moverStock(_: EstadoStock, form: FormData): Promise<EstadoStock> {
  const { sesion, equipos } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("equipos:operar")) return { error: MENSAJES_EQUIPOS["AUT-SIN-PERMISO"] };
  const tipo = textoDe(form, "tipo");
  const fecha = fechaISOdeTexto(textoDe(form, "fecha")) || hoyTextoISO();
  const articuloId = numeroDe(form, "articuloId");
  const varianteId = numeroDe(form, "varianteId");
  const cantidad = numeroDe(form, "cantidad");
  const motivo = textoDe(form, "motivo") || null;
  if (articuloId === null || cantidad === null) return { error: "Completá artículo y cantidad." };
  try {
    if (tipo === "TRASLADO") {
      const origenId = numeroDe(form, "origenId");
      const destinoId = numeroDe(form, "destinoId");
      if (origenId === null || destinoId === null) return { error: "Elegí depósito origen y destino." };
      await equipos.moverStock(actor, { tipo: "TRASLADO", origenId, destinoId, articuloId, varianteId, cantidad, fecha, motivo });
    } else if (tipo === "AJUSTE" || tipo === "INGRESO") {
      const depositoId = numeroDe(form, "depositoId");
      if (depositoId === null) return { error: "Elegí un depósito." };
      await equipos.moverStock(actor, { tipo, depositoId, articuloId, varianteId, cantidad, fecha, motivo });
    } else {
      return { error: "Tipo de movimiento no válido." };
    }
  } catch (error) {
    return { error: mensajeEquipo(error) };
  }
  revalidatePath("/equipos/depositos");
  revalidatePath("/equipos/articulos");
  return { guardado: true };
}

function hoyTextoISO(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}
