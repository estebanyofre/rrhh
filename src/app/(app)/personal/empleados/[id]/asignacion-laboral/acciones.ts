"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { EstadoAsignacionLaboral } from "@/components/personal/FormularioAsignacionLaboral";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

const esquema = z.object({
  establecimiento: z.union([z.literal(""), z.string().regex(/^[1-9]\d*$/).transform(Number)]),
  regimen: z.string().trim().min(1),
  convenio: z.string().trim(),
  fuente: z.string().trim().min(1),
  validadoPor: z.string().trim(),
  vigenteDesde: z.iso.date(),
  motivo: z.string().trim(),
});

/** TK-70 · UC-82: guarda la nueva asignación laboral y vuelve a la historia. */
export async function guardarAsignacionLaboral(
  id: number, _: EstadoAsignacionLaboral, form: FormData,
): Promise<EstadoAsignacionLaboral> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return { error: "No tenés permiso para asignar el régimen laboral." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "El legajo no es válido." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor : "";
  };
  const datos = {
    establecimiento: texto("establecimiento"),
    regimen: texto("regimen"),
    convenio: texto("convenio"),
    fuente: texto("fuente"),
    validadoPor: texto("validadoPor"),
    vigenteDesde: texto("vigenteDesde"),
    motivo: texto("motivo"),
  };
  const entrada = esquema.safeParse(datos);
  if (!entrada.success) {
    return { datos, error: "Completá régimen, fuente y una fecha de inicio válida." };
  }
  try {
    await personal.asignarRegimenLaboral(actor, {
      empleadoId: idDe<"Empleado">(id),
      establecimientoId: entrada.data.establecimiento === ""
        ? null
        : idDe<"Establecimiento">(entrada.data.establecimiento),
      regimen: entrada.data.regimen,
      convenio: entrada.data.convenio || null,
      fuente: entrada.data.fuente,
      validadoPor: entrada.data.validadoPor || null,
      vigenteDesde: entrada.data.vigenteDesde,
      motivo: entrada.data.motivo || null,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "EMP-VIGENCIA-SOLAPADA":
        return { datos, error: "La fecha debe ser posterior al ingreso y al inicio de la asignación abierta." };
      case "LAB-ESTABLECIMIENTO-NO-DISPONIBLE":
        return { datos, error: "El establecimiento elegido ya no está disponible." };
      case "LAB-REGIMEN-REQUERIDO":
        return { datos, error: "El régimen laboral es obligatorio." };
      case "LAB-FUENTE-REQUERIDA":
        return { datos, error: "La fuente de la asignación es obligatoria." };
      case "AUT-SIN-PERMISO":
      case "EMP-NO-ENCONTRADO":
        return { datos, error: "No podés asignar el régimen laboral de este legajo." };
      default: throw error;
    }
  }
  revalidatePath("/personal/empleados");
  revalidatePath(`/personal/empleados/${id}`);
  redirect(`/personal/empleados/${id}?vista=historia`);
}
