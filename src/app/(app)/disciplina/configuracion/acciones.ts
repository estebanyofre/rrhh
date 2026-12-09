"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { crearContenedor } from "@/lib/container";
import { DomainError } from "@/domain/shared/DomainError";

const positivo = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(32767));
const base = { nombre: z.string().trim().min(1), activo: z.boolean() };
const esquema = z.discriminatedUnion("tipo", [
  z.object({ ...base, tipo: z.literal("falta"), descuenta: z.boolean(), certificado: z.boolean() }),
  z.object({ ...base, tipo: z.literal("nivel"), peso: positivo, meses: positivo }),
]);

export async function guardarCatalogo(tipo: "falta" | "nivel", id: string, _: string, form: FormData): Promise<string> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("disciplina:administrar")) return "No tenés permiso para editar los catálogos.";
  const datos = esquema.safeParse({
    tipo, nombre: form.get("nombre"), activo: form.has("activo"),
    descuenta: form.has("descuenta"), certificado: form.has("certificado"),
    peso: form.get("peso"), meses: form.get("meses"),
  });
  if (!datos.success) return "Completá el nombre y revisá que los valores numéricos sean enteros positivos.";
  try {
    await disciplina.editarCatalogo(actor, id, datos.data);
  } catch (error) {
    if (error instanceof DomainError) return "No se pudo guardar el registro. Revisá los datos y tus permisos.";
    throw error;
  }
  revalidatePath("/disciplina/configuracion");
  return "";
}
