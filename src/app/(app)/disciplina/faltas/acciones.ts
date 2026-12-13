"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoRegistroFalta } from "@/components/disciplina/FormularioRegistroFalta";

const id = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int());
const esquema = z.object({ empleado: id, tipo: id, desde: z.iso.date(), hasta: z.iso.date() });

export async function guardarFalta(_: EstadoRegistroFalta, form: FormData): Promise<EstadoRegistroFalta> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("faltas:registrar")) return { error: "No tenés permiso para registrar faltas." };
  const datos = esquema.safeParse({
    empleado: form.get("empleado"), tipo: form.get("tipo"), desde: form.get("desde"), hasta: form.get("hasta"),
  });
  if (!datos.success) return { error: "Seleccioná un legajo, un tipo de falta y fechas válidas." };
  const { empleado, tipo, desde, hasta } = datos.data;
  try {
    await disciplina.registrarFalta(actor, {
      empleadoId: idDe<"Empleado">(empleado), tipoFaltaId: idDe<"TipoFalta">(tipo), desde, hasta,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "FAL-FECHAS-INVALIDAS": return { error: "Revisá el orden de las fechas y que el inicio no sea futuro." };
      case "FAL-SOLAPADA": return { error: "Ya hay una falta que coincide con parte del período." };
      case "FAL-EMPLEADO-INACTIVO": return { error: "El período está fuera de las fechas laborales del empleado." };
      case "AUT-SIN-PERMISO":
      case "AUT-FUERA-DE-ALCANCE": return { error: "El legajo o tipo de falta no está disponible para este registro." };
      default: throw error;
    }
  }
  revalidatePath("/disciplina/faltas");
  return { guardada: true };
}

/** Acción de la fila del listado: borra la falta y sus certificados con confirmación. */
export async function borrarFaltaDesdeListado(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("faltas:revisar")) return { error: "No tenés permiso para borrar faltas." };
  const falta = id.safeParse(form.get("falta"));
  if (!falta.success) return { error: "La falta no es válida." };
  try {
    await disciplina.borrarFalta(actor, idDe<"Falta">(falta.data));
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "FAL-CON-CERTIFICADOS") {
      return { error: "La falta tiene certificados. Admin o RRHH debe eliminarlos antes de borrar la falta." };
    }
    if (error instanceof DomainError && ["AUT-SIN-PERMISO", "AUT-FUERA-DE-ALCANCE"].includes(error.codigo)) {
      return { error: "La falta no está disponible para borrar." };
    }
    if (error instanceof DomainError && error.codigo === "FAL-PERIODO-PAGADO") {
      return { error: "La falta pertenece a un período con planilla pagada y no se puede borrar." };
    }
    throw error;
  }
  revalidatePath("/disciplina/faltas");
  revalidatePath("/liquidacion/planillas");
  revalidatePath("/liquidacion/planillas/[periodo]", "page");
  return {};
}
