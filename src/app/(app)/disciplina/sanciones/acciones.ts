"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoRegistroSancion } from "@/components/disciplina/FormularioRegistroSancion";
import type { EstadoAnulacion } from "@/components/disciplina/FormularioAnularSancion";

const id = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int());
const esquema = z.object({
  empleado: id, nivel: id, hecho: z.iso.date(), aplicacion: z.iso.date(),
  titulo: z.string().trim().min(1), descripcion: z.string().trim().nullable(),
});

export async function anularSancion(objetivo: string, _: EstadoAnulacion, form: FormData): Promise<EstadoAnulacion> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (actor?.perfil !== "RRHH" || !actor.permisos.has("sanciones:anular")) {
    return { error: "No tenés permiso para anular sanciones." };
  }
  const sancion = id.safeParse(objetivo);
  if (!sancion.success) return { error: "La sanción no es válida." };
  const motivo = z.string().trim().min(1).safeParse(form.get("motivo"));
  if (!motivo.success) return { error: "Ingresá el motivo de la anulación." };
  try {
    await disciplina.anularSancion(actor, idDe<"Sancion">(sancion.data), motivo.data);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "AUT-SIN-PERMISO": return { error: "No tenés permiso para anular sanciones." };
      case "SAN-MOTIVO-REQUERIDO": return { error: "Ingresá el motivo de la anulación." };
      case "SAN-TRANSICION-INVALIDA": return { error: "La sanción ya no se puede anular." };
      default: throw error;
    }
  }
  revalidatePath("/disciplina/sanciones");
  return { anulada: true };
}

export async function guardarSancion(_: EstadoRegistroSancion, form: FormData): Promise<EstadoRegistroSancion> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("sanciones:registrar")) return { error: "No tenés permiso para registrar sanciones." };
  const entrada = esquema.safeParse({
    empleado: form.get("empleado"), nivel: form.get("nivel"), hecho: form.get("hecho"),
    aplicacion: form.get("aplicacion"), titulo: form.get("titulo"), descripcion: form.get("descripcion"),
  });
  if (!entrada.success) return { error: "Completá el legajo, nivel, motivo y fechas de la sanción." };
  const { empleado, nivel, ...datos } = entrada.data;
  try {
    await disciplina.registrarSancion(actor, { ...datos, empleado: idDe<"Empleado">(empleado), nivel: idDe<"NivelSancion">(nivel) });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "SAN-FECHAS-INVALIDAS": return { error: "La fecha del hecho no puede ser posterior a la aplicación, y la aplicación no puede ser futura." };
      case "SAN-EMPLEADO-INACTIVO": return { error: "Las fechas están fuera del período laboral del empleado." };
      case "SAN-TITULO-REQUERIDO": return { error: "Ingresá el motivo breve de la sanción." };
      case "AUT-SIN-PERMISO":
      case "AUT-FUERA-DE-ALCANCE": return { error: "El legajo o nivel no está disponible para este registro." };
      default: throw error;
    }
  }
  revalidatePath("/disciplina/sanciones");
  return { guardada: true };
}
