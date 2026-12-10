"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { crearContenedor } from "@/lib/container";
import { DomainError } from "@/domain/shared/DomainError";
import type { ResultadoEdicionCatalogo } from "@/components/disciplina/FormularioCatalogo";

const positivo = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(32767));
const base = { nombre: z.string().trim().min(1), activo: z.boolean() };
const esquema = z.discriminatedUnion("tipo", [
  z.object({ ...base, tipo: z.literal("falta"), descuenta: z.boolean(), certificado: z.boolean() }),
  z.object({ ...base, tipo: z.literal("nivel"), peso: positivo, meses: positivo }),
]);

const MENSAJE_SIN_PERMISO = "No tenés permiso para editar los catálogos.";

const mensajesPorCodigo: Record<string, string> = {
  "AUT-SIN-PERMISO": MENSAJE_SIN_PERMISO,
  "AUT-FUERA-DE-ALCANCE": "Ese registro ya no está disponible para tu usuario.",
  "DIS-CATALOGO-INVALIDO": "Revisá el nombre y los valores ingresados: el nombre no puede estar vacío y el peso de riesgo y la vigencia en meses deben ser enteros entre 1 y 32767.",
};

function mensajeDeValidacion(error: z.ZodError): string {
  const campo = error.issues[0]?.path[0];
  if (campo === "peso" || campo === "meses") {
    return "El peso de riesgo y la vigencia en meses deben ser enteros entre 1 y 32767.";
  }
  if (campo === "nombre") return "Completá el nombre del catálogo.";
  return "Revisá los datos ingresados.";
}

export async function guardarCatalogo(
  tipo: "falta" | "nivel",
  id: string,
  _estado: ResultadoEdicionCatalogo,
  form: FormData,
): Promise<ResultadoEdicionCatalogo> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("disciplina:administrar")) {
    return { error: MENSAJE_SIN_PERMISO, guardada: false };
  }
  const datos = esquema.safeParse({
    tipo, nombre: form.get("nombre"), activo: form.has("activo"),
    descuenta: form.has("descuenta"), certificado: form.has("certificado"),
    peso: form.get("peso"), meses: form.get("meses"),
  });
  if (!datos.success) return { error: mensajeDeValidacion(datos.error), guardada: false };
  try {
    await disciplina.editarCatalogo(actor, id, datos.data);
  } catch (error) {
    if (error instanceof DomainError) {
      return {
        error: mensajesPorCodigo[error.codigo] ?? "No se pudo guardar el registro. Revisá los datos e intentá de nuevo.",
        guardada: false,
      };
    }
    throw error;
  }
  revalidatePath("/disciplina/configuracion");
  return { error: null, guardada: true };
}
