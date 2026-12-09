"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { EstadoCambioAsignacion } from "@/components/personal/FormularioCambioAsignacion";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

const esquema = z.object({
  categoria: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int()),
  vigenteDesde: z.iso.date(),
  motivo: z.string().trim(),
});

export async function guardarCambioCategoria(id: number, _: EstadoCambioAsignacion, form: FormData): Promise<EstadoCambioAsignacion> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) return { error: "No tenés permiso para cambiar la categoría." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "El legajo no es válido." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor : "";
  };
  const datos = { categoria: texto("categoria"), vigenteDesde: texto("vigenteDesde"), motivo: texto("motivo") };
  const entrada = esquema.safeParse(datos);
  if (!entrada.success) return { datos, error: "Seleccioná una categoría y una fecha de inicio válida." };
  try {
    await personal.cambiarCategoriaEmpleado(actor, {
      empleadoId: idDe<"Empleado">(id), categoriaId: idDe<"Categoria">(entrada.data.categoria),
      vigenteDesde: entrada.data.vigenteDesde, motivo: entrada.data.motivo || undefined,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    switch (error.codigo) {
      case "EMP-VIGENCIA-SOLAPADA": return { datos, error: "La fecha nueva debe ser posterior al inicio de la asignación abierta." };
      case "EMP-CATEGORIA-NO-DISPONIBLE": return { datos, error: "La categoría elegida ya no está disponible." };
      case "AUT-SIN-PERMISO":
      case "EMP-NO-ENCONTRADO": return { datos, error: "No podés cambiar la categoría de este legajo." };
      default: throw error;
    }
  }
  revalidatePath("/personal/empleados");
  revalidatePath(`/personal/empleados/${id}`);
  redirect(`/personal/empleados/${id}?vista=historia`);
}
