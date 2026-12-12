"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoNuevoPrecio } from "@/components/personal/FormularioNuevoPrecio";
import type { EstadoEdicionCategoria } from "@/components/personal/FormularioEditarCategoria";
import type { EstadoPresentismo } from "@/components/liquidacion/FormularioPresentismo";
import { leerCentavos } from "../importe";

/** Acepta el ISO del selector de fecha y, por compatibilidad, el texto DD/MM/AAAA. */
function aISO(valor: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

const errores = new Map([
  ["CAT-FECHA-NO-PRIMER-DIA", "Ingresá el inicio el primer día del mes."],
  ["CAT-VIGENCIA-SOLAPADA", "El nuevo precio debe comenzar después del último inicio de vigencia."],
  ["CAT-SIN-PRECIO-VIGENTE", "La categoría ya no tiene un precio abierto para cambiar."],
  ["CAT-IMPORTE-INVALIDO", "Ingresá un importe mayor que cero, con hasta dos decimales."],
]);

export async function guardarPrecio(id: number, _: EstadoNuevoPrecio, form: FormData): Promise<EstadoNuevoPrecio> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) return { error: "No tenés permiso para cambiar precios." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "La categoría no es válida." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const datos = { importe: texto("importe"), vigenteDesde: texto("vigenteDesde"), motivo: texto("motivo") };
  // El selector de fecha entrega ISO; se acepta también el texto DD/MM/AAAA ya cargado.
  const vigenteDesde = aISO(datos.vigenteDesde);
  if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])-01$/.test(vigenteDesde)) {
    return { datos, error: "Ingresá el inicio el primer día del mes." };
  }
  let retroactivo;
  try {
    retroactivo = await personal.cambiarPrecioCategoria(actor, {
      categoriaId: idDe<"Categoria">(id),
      importeCentavos: leerCentavos(datos.importe),
      vigenteDesde,
      motivo: datos.motivo || undefined,
    });
  } catch (error) {
    const mensaje = error instanceof DomainError ? errores.get(error.codigo) : undefined;
    if (mensaje) return { datos, error: mensaje };
    throw error;
  }
  revalidatePath(`/personal/categorias/${id}`);
  revalidatePath("/personal/categorias");
  return retroactivo ? { guardado: true, retroactivo } : { guardado: true };
}

const erroresEdicion = new Map([
  ["CAT-NOMBRE-VACIO", "Ingresá un nombre para la categoría."],
  ["CAT-IMPORTE-INVALIDO", "Ingresá un importe mayor que cero, con hasta dos decimales."],
  ["CAT-FECHA-NO-PRIMER-DIA", "La vigencia debe empezar el primer día de un mes."],
  ["CAT-VIGENCIA-SOLAPADA", "La fecha desde se solapa con el precio anterior. Debe ser posterior a su cierre."],
  ["CAT-PRECIO-EN-USO", "Este precio ya se usó en una planilla y no se puede corregir. Para cambiar el importe, cargá un nuevo precio desde el historial."],
  ["CAT-SIN-PRECIO-VIGENTE", "La categoría no tiene un precio abierto para corregir."],
  ["CAT-NO-ENCONTRADA", "La categoría ya no está disponible."],
]);

/** UC-10: corrige el nombre y, si el formulario trae precio, el importe y la fecha desde del precio vigente. */
export async function guardarEdicion(
  id: number, _: EstadoEdicionCategoria, form: FormData,
): Promise<EstadoEdicionCategoria> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) return { error: "No tenés permiso para editar categorías." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "La categoría no es válida." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const datos = { nombre: texto("nombre"), importe: texto("importe"), vigenteDesde: texto("vigenteDesde") };
  if (!datos.nombre) return { datos, error: "Ingresá un nombre para la categoría." };
  const conPrecio = form.has("importe") || form.has("vigenteDesde");
  const vigenteDesde = aISO(datos.vigenteDesde);
  if (conPrecio) {
    if (leerCentavos(datos.importe) <= 0) {
      return { datos, error: "Ingresá un importe mayor que cero, con hasta dos decimales." };
    }
    if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])-01$/.test(vigenteDesde)) {
      return { datos, error: "Ingresá la vigencia el primer día del mes." };
    }
  }
  try {
    await personal.editarCategoria(actor, {
      categoriaId: idDe<"Categoria">(id),
      nombre: datos.nombre,
      ...(conPrecio ? { importeCentavos: leerCentavos(datos.importe), vigenteDesde } : {}),
    });
  } catch (error) {
    const mensaje = error instanceof DomainError ? erroresEdicion.get(error.codigo) : undefined;
    if (mensaje) return { datos, error: mensaje };
    throw error;
  }
  revalidatePath(`/personal/categorias/${id}`);
  revalidatePath(`/personal/categorias/${id}/editar`);
  revalidatePath("/personal/categorias");
  return { guardada: true };
}

export async function desactivarCategoria(id: number): Promise<{ error?: string }> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("categorias:administrar")) return { error: "No tenés permiso para desactivar categorías." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "La categoría no es válida." };
  try {
    await personal.desactivarCategoria(actor, idDe<"Categoria">(id));
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "CAT-CON-EMPLEADOS") {
      return { error: "La categoría tiene empleados con asignación vigente y no se puede desactivar." };
    }
    if (error instanceof DomainError && error.codigo === "CAT-NO-ENCONTRADA") {
      return { error: "La categoría ya no está disponible." };
    }
    throw error;
  }
  revalidatePath(`/personal/categorias/${id}`);
  revalidatePath("/personal/categorias");
  return {};
}

/** UC-28 (mismo parseo textual que en Conceptos): porcentaje a milésimas. */
function parsearTasaMilesimas(texto: string): number | null {
  const partes = /^(\d{1,3})(?:\.(\d{1,3}))?$/.exec(texto.replace(",", ".").trim());
  return partes ? Number(partes[1]) * 1000 + Number((partes[2] ?? "").padEnd(3, "0")) : null;
}

/**
 * UC-45 · TK-67: configura el presentismo de esta categoría desde su detalle.
 * Exige `conceptos:administrar` (acceso de Finanzas conservado), sin ampliar
 * la gestión de precios, que sigue en `categorias:administrar`.
 */
export async function guardarPresentismoCategoria(
  id: number, _: EstadoPresentismo, form: FormData,
): Promise<EstadoPresentismo> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) {
    return { error: "No tenés permiso para configurar el presentismo." };
  }
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "La categoría no es válida." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const formaTexto = texto("forma");
  const forma = formaTexto === "FIJO" || formaTexto === "PORCENTAJE" ? formaTexto : null;
  const baseTexto = texto("base");
  const base = baseTexto === "SALARIO_BASICO" || baseTexto === "BRUTO_SIN_FALTAS" ? baseTexto : null;
  const efectoTexto = texto("efecto");
  const efecto = efectoTexto === "" ? undefined
    : efectoTexto === "PERDIDA_TOTAL" || efectoTexto === "PRORRATEO" ? efectoTexto : null;
  const prorrateoTexto = texto("prorrateoPor");
  const prorrateoPor = prorrateoTexto === "" ? undefined
    : prorrateoTexto === "DIAS" || prorrateoTexto === "HORAS" ? prorrateoTexto : null;
  const criterioTexto = texto("criterio");
  const criterio = criterioTexto === "" ? undefined
    : criterioTexto === "ANTERIOR" || criterioTexto === "CONFIRMADO" ? criterioTexto : null;
  const vigenciaTexto = texto("vigencia");
  const vigenteDesde = /^\d{4}-\d{2}$/.test(vigenciaTexto) ? `${vigenciaTexto}-01` : vigenciaTexto;
  const valorTexto = texto("valor");

  const errores: { [campo: string]: string } = {};
  if (!forma) errores.forma = "Elegí si es monto fijo o porcentaje.";
  if (!base) errores.base = "Elegí la base: salario básico o bruto sin faltas.";
  if (efecto === null) errores.efecto = "Elegí pérdida total o prorrateo.";
  if (prorrateoPor === null) errores.prorrateoPor = "Elegí prorrateo por días u horas.";
  if (criterio === null) errores.criterio = "Elegí el criterio de faltas.";
  const montoCentavos = forma === "FIJO" ? leerCentavos(valorTexto) : null;
  const tasa = forma === "PORCENTAJE" ? parsearTasaMilesimas(valorTexto) : null;
  if (forma === "FIJO" && (!montoCentavos || montoCentavos <= 0)) {
    errores.valor = "El monto fijo tiene que ser mayor a cero, con hasta dos decimales.";
  }
  if (forma === "PORCENTAJE" && (tasa === null || tasa > 100000)) {
    errores.valor = "El porcentaje tiene que estar entre 0 y 100, con hasta tres decimales.";
  }
  if (!/^\d{4}-\d{2}-01$/.test(vigenteDesde)) errores.vigencia = "Elegí el mes desde el que rige.";
  if (Object.keys(errores).length > 0) return { errores };

  try {
    await liquidacion.configurarPresentismo(actor, {
      categoriaId: id,
      forma: forma!, base: base!,
      tasa: forma === "PORCENTAJE" ? tasa : null,
      montoCentavos: forma === "FIJO" ? montoCentavos : null,
      vigenteDesde,
      efecto: efecto || undefined,
      prorrateoPor: prorrateoPor || undefined,
      criterio: criterio || undefined,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para configurar el presentismo." };
    const campo = error.codigo === "LIQ-PRESENTISMO-VALOR-INVALIDO" ? "valor"
      : error.codigo === "LIQ-PRESENTISMO-VIGENCIA-INVALIDA" || error.codigo === "LIQ-PRESENTISMO-VIGENCIA-SOLAPADA"
        ? "vigencia"
        : error.codigo === "LIQ-CONCEPTO-NO-ENCONTRADO" ? "categoria" : null;
    const mensaje = error.codigo === "LIQ-PRESENTISMO-VIGENCIA-SOLAPADA"
      ? "Esa vigencia se solapa con la configuración vigente de la categoría."
      : error.codigo === "LIQ-PRESENTISMO-VIGENCIA-INVALIDA"
        ? "Elegí el mes desde el que rige."
        : "Revisá el valor cargado.";
    if (!campo) throw error;
    return { errores: { [campo]: mensaje } };
  }
  revalidatePath(`/personal/categorias/${id}`);
  return { guardado: true };
}
