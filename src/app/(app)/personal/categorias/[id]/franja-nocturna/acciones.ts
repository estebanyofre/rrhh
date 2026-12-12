"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoFranjaNocturnaCategoria } from "@/components/personal/FormularioFranjaNocturnaCategoria";

/** Acepta el ISO del selector de fecha y, por compatibilidad, el texto DD/MM/AAAA. */
function aISO(valor: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

/** Hora del selector (`HH:MM`) a minutos desde las 00:00; `null` si no es una hora válida. */
function aMinutos(valor: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(valor);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

const errores = new Map([
  ["LIQ-FRANJA-NOCTURNA-VALOR-INVALIDO", "Revisá la franja: el inicio y el fin deben ser horas válidas y distintas."],
  ["LIQ-FRANJA-NOCTURNA-REDUCIDA", "La franja no puede reducir la legal de 21:00 a 06:00: empezá a las 21:00 o antes y terminá a las 06:00 o después."],
  ["LIQ-FRANJA-NOCTURNA-VIGENCIA-INVALIDA", "Ingresá una fecha de vigencia válida."],
  ["LIQ-FRANJA-NOCTURNA-VIGENCIA-SOLAPADA", "La nueva configuración debe empezar después de la vigencia anterior."],
  ["CAT-NO-ENCONTRADA", "La categoría ya no está disponible."],
]);

/** TK-68 · UC-77 · RN-LIQ-49: guarda la nueva franja nocturna de la categoría. */
export async function guardarFranjaNocturnaCategoria(
  id: number,
  _: EstadoFranjaNocturnaCategoria,
  form: FormData,
): Promise<EstadoFranjaNocturnaCategoria> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) {
    return { error: "No tenés permiso para configurar la franja nocturna." };
  }
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "La categoría no es válida." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const datos = {
    desde: texto("desde"),
    hasta: texto("hasta"),
    vigenteDesde: texto("vigenteDesde"),
    motivo: texto("motivo"),
  };

  const categoriaId = idDe<"Categoria">(id);
  const categoria = await personal.consultarHistorialCategoria(actor, categoriaId);
  if (!categoria) return { datos, error: "La categoría ya no está disponible." };

  const desdeMinutos = aMinutos(datos.desde);
  const hastaMinutos = aMinutos(datos.hasta);
  if (desdeMinutos === null || hastaMinutos === null) {
    return { datos, error: "Ingresá una hora válida para el inicio y el fin de la franja." };
  }
  const vigenteDesde = aISO(datos.vigenteDesde);
  if (!vigenteDesde) return { datos, error: "Ingresá una fecha de vigencia válida." };

  try {
    await personal.configurarFranjaNocturnaCategoria(actor, {
      categoriaId,
      desdeMinutos,
      hastaMinutos,
      vigenteDesde,
      motivo: datos.motivo || null,
    });
  } catch (error) {
    const mensaje = error instanceof DomainError ? errores.get(error.codigo) : undefined;
    if (mensaje) return { datos, error: mensaje };
    throw error;
  }
  revalidatePath(`/personal/categorias/${id}/franja-nocturna`);
  revalidatePath(`/personal/categorias/${id}`);
  return { guardado: true };
}
