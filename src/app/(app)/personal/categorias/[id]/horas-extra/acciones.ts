"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoHorasExtraCategoria } from "@/components/personal/FormularioHorasExtraCategoria";

/** Acepta el ISO del selector de fecha y, por compatibilidad, el texto DD/MM/AAAA. */
function aISO(valor: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

const errores = new Map([
  ["LIQ-HORAS-EXTRA-ALCANCE-INVALIDO", "Elegí un criterio diario o mensual."],
  ["LIQ-HORAS-EXTRA-VALOR-INVALIDO", "Revisá el umbral y el divisor: el umbral va en minutos dentro del día o del mes y el divisor es un entero mayor que cero."],
  ["LIQ-HORAS-EXTRA-VIGENCIA-INVALIDA", "Ingresá una fecha de vigencia válida."],
  ["LIQ-HORAS-EXTRA-VIGENCIA-SOLAPADA", "La nueva configuración debe empezar después de la vigencia anterior."],
  ["CAT-NO-ENCONTRADA", "La categoría ya no está disponible."],
]);

/** TK-67: guarda la nueva configuración de horas extra de la categoría. */
export async function guardarHorasExtraCategoria(
  id: number,
  _: EstadoHorasExtraCategoria,
  form: FormData,
): Promise<EstadoHorasExtraCategoria> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) {
    return { error: "No tenés permiso para configurar horas extra." };
  }
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "La categoría no es válida." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const datos = {
    alcance: texto("alcance"),
    umbralMinutos: texto("umbralMinutos"),
    divisorHoras: texto("divisorHoras"),
    vigenteDesde: texto("vigenteDesde"),
    motivo: texto("motivo"),
  };

  const categoriaId = idDe<"Categoria">(id);
  const categoria = await personal.consultarHistorialCategoria(actor, categoriaId);
  if (!categoria) return { datos, error: "La categoría ya no está disponible." };

  const entero = (valor: string): number =>
    /^-?\d+$/.test(valor) ? Number(valor) : Number.NaN;
  const umbralMinutos = entero(datos.umbralMinutos);
  const divisorHoras = datos.divisorHoras === "" ? null : entero(datos.divisorHoras);
  if (!Number.isSafeInteger(umbralMinutos)) {
    return { datos, error: "Ingresá el umbral en minutos como un número entero." };
  }
  if (categoria.modalidad === "MENSUAL" && divisorHoras === null) {
    return { datos, error: "Ingresá el divisor de horas de esta categoría: es un entero mayor que cero." };
  }
  if (divisorHoras !== null && !Number.isSafeInteger(divisorHoras)) {
    return { datos, error: "Ingresá el divisor de horas como un número entero mayor que cero." };
  }
  const vigenteDesde = aISO(datos.vigenteDesde);
  if (!vigenteDesde) return { datos, error: "Ingresá una fecha de vigencia válida." };

  try {
    await personal.configurarHorasExtraCategoria(actor, {
      categoriaId,
      modalidadCategoria: categoria.modalidad,
      alcance: datos.alcance as "DIARIO" | "MENSUAL",
      umbralMinutos,
      divisorHoras,
      vigenteDesde,
      motivo: datos.motivo || null,
    });
  } catch (error) {
    const mensaje = error instanceof DomainError ? errores.get(error.codigo) : undefined;
    if (mensaje) return { datos, error: mensaje };
    throw error;
  }
  revalidatePath(`/personal/categorias/${id}/horas-extra`);
  revalidatePath(`/personal/categorias/${id}`);
  return { guardado: true };
}
