"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type {
  EstadoCalendarioFeriados,
  EstadoFormularioConfirmacionFeriado,
} from "@/components/liquidacion/CalendarioFeriados";
import type { EstadoConfirmacionMasiva } from "@/components/liquidacion/ConfirmacionMasivaFeriados";
import type {
  EstadoConfirmarImportacion,
  EstadoPrevisualizarImportacion,
} from "@/components/liquidacion/ImportacionFeriados";
import type { TipoCalendario, TramoEfectivo } from "@/application/liquidacion/CalendarioFeriados";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { fechaISOdeTexto } from "./fechas";

/**
 * TK-68 · UC-75 (RN-LIQ-47) y UC-76 (RN-LIQ-48), ampliado en TK-103: acciones
 * del calendario de días especiales (con la marca «paga si no trabaja» del día
 * no laborable), de la confirmación de tramos efectivos y de su confirmación
 * masiva, y de la importación anual de feriados (UC-102). Convierten el
 * formulario (fecha DD/MM/AAAA o del selector, tramos HH:MM) al contrato del
 * caso de uso y traducen los códigos estables a mensajes para la pantalla. El
 * permiso `feriados:administrar` se verifica antes de leer o escribir.
 *
 * El contenedor expone en `liquidacion` guardarDiaCalendario,
 * corregirDiaCalendario, eliminarDiaCalendario, consultarCalendario,
 * guardarConfirmacionFeriado, consultarConfirmacionFeriado,
 * confirmarMasivamenteJornada, previsualizarImportacionFeriados y
 * confirmarImportacionFeriados.
 */

const RUTA = "/liquidacion/feriados";

const MENSAJES_DIA: Record<string, string> = {
  "FER-CALENDARIO-DUPLICADO": "Esa fecha ya está cargada en el calendario: una misma fecha solo puede cargarse una vez.",
  "FER-CALENDARIO-NOMBRE-REQUERIDO": "El nombre del día es obligatorio.",
  "FER-CALENDARIO-TIPO-INVALIDO": "Elegí el tipo de día: feriado nacional o día no laborable.",
  "FER-CALENDARIO-FECHA-INVALIDA": "Ingresá una fecha válida (DD/MM/AAAA).",
  "FER-CALENDARIO-PAGA-INVALIDA": "La marca «se paga aunque no se trabaje» solo vale en un día no laborable.",
  "FER-CALENDARIO-RANGO-INVALIDO": "Revisá las fechas: «desde» no puede ser posterior a «hasta».",
  "FER-CALENDARIO-NO-ENCONTRADO": "Ese día ya no está en el calendario.",
  "FER-CALENDARIO-CON-CONFIRMACIONES": "Este día ya tiene confirmaciones guardadas: no se puede eliminar ni cambiar su tipo.",
  "AUT-SIN-PERMISO": "No tenés permiso para administrar el calendario de feriados.",
  "AUT-FUERA-DE-ALCANCE": "El legajo está fuera de tu alcance.",
  "EMP-NO-ENCONTRADO": "El legajo no existe o no podés verlo.",
};

const MENSAJES_CONFIRMACION: Record<string, string> = {
  "FER-CONFIRMACION-MOTIVO-REQUERIDO": "El motivo de la confirmación o corrección es obligatorio.",
  "FER-CONFIRMACION-TRAMO-INVALIDO": "Revisá los tramos: desde y hasta deben ser horas válidas y distintas; 24:00 solo vale como hasta.",
  "FER-CONFIRMACION-TRAMO-SOLAPADO": "Los tramos se solapan entre sí, también a través de la medianoche: revisá los horarios cargados.",
  "FER-CONFIRMACION-TIPO-INVALIDO": "Solo se confirman tramos en un feriado nacional o en un día no laborable.",
  "FER-CONFIRMACION-EMPLEADO-INACTIVO": "El empleado no estaba activo en la fecha de este día especial.",
  "FER-CALENDARIO-NO-ENCONTRADO": "Ese día especial ya no está en el calendario.",
  "AUT-SIN-PERMISO": "No tenés permiso para confirmar trabajo en feriados.",
  "AUT-FUERA-DE-ALCANCE": "El legajo está fuera de tu alcance.",
  "EMP-NO-ENCONTRADO": "El legajo no existe o no podés verlo.",
};

/** HH:MM a minutos desde la medianoche; `24:00` vale 1440 solo como hasta. NaN si no es válida. */
function minutosDeHHMM(valor: string, esHasta: boolean): number {
  const coincidencia = /^(\d{1,2}):(\d{2})$/.exec(valor.trim());
  if (!coincidencia) return Number.NaN;
  const horas = Number(coincidencia[1]);
  const minutos = Number(coincidencia[2]);
  if (minutos > 59 || horas > 24 || (horas === 24 && (minutos !== 0 || !esHasta))) return Number.NaN;
  return horas * 60 + minutos;
}

function texto(form: FormData, campo: string): string {
  const valor = form.get(campo);
  return typeof valor === "string" ? valor.trim() : "";
}

const esquemaDia = z.object({
  operacion: z.enum(["alta", "correccion", "eliminar"]),
  id: z.string(),
  fecha: z.string(),
  nombre: z.string(),
  tipo: z.string(),
});

export async function guardarDiaCalendario(
  _: EstadoCalendarioFeriados,
  form: FormData,
): Promise<EstadoCalendarioFeriados> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("feriados:administrar")) {
    return { error: MENSAJES_DIA["AUT-SIN-PERMISO"]! };
  }

  const entrada = esquemaDia.safeParse({
    operacion: texto(form, "operacion") === "corregir" ? "correccion" : texto(form, "operacion"),
    id: texto(form, "id"),
    fecha: texto(form, "fecha"),
    nombre: texto(form, "nombre"),
    tipo: texto(form, "tipo"),
  });
  if (!entrada.success) return { error: "Completá los datos del día." };
  const { operacion, nombre, tipo } = entrada.data;
  // TK-103 · UC-75: la marca solo la envía la casilla habilitada (día no laborable).
  const pagaSiNoTrabaja = texto(form, "pagaSiNoTrabaja") === "1";
  const datos = {
    fecha: entrada.data.fecha, nombre, tipo,
    pagaSiNoTrabaja: pagaSiNoTrabaja ? "1" : undefined,
  };

  const idValido = /^[1-9]\d*$/.test(entrada.data.id) ? Number(entrada.data.id) : NaN;
  if (operacion !== "alta" && !Number.isSafeInteger(idValido)) {
    return { datos, error: "El día elegido no es válido." };
  }
  const tipoValido = (valor: string): TipoCalendario | null =>
    valor === "FERIADO_NACIONAL" || valor === "DIA_NO_LABORABLE" ? valor : null;

  try {
    if (operacion === "alta") {
      const fecha = fechaISOdeTexto(entrada.data.fecha);
      if (!fecha) return { datos, error: MENSAJES_DIA["FER-CALENDARIO-FECHA-INVALIDA"]! };
      const tipoDia = tipoValido(tipo);
      if (!tipoDia) return { datos, error: MENSAJES_DIA["FER-CALENDARIO-TIPO-INVALIDO"]! };
      await liquidacion.guardarDiaCalendario(actor, { fecha, nombre, tipo: tipoDia, pagaSiNoTrabaja });
    } else if (operacion === "correccion") {
      const tipoDia = tipoValido(tipo);
      if (!tipoDia) return { datos, error: MENSAJES_DIA["FER-CALENDARIO-TIPO-INVALIDO"]! };
      await liquidacion.corregirDiaCalendario(actor, idValido, { nombre, tipo: tipoDia, pagaSiNoTrabaja });
    } else {
      await liquidacion.eliminarDiaCalendario(actor, idValido);
    }
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { datos, error: MENSAJES_DIA[error.codigo] ?? "No se pudo guardar el día. Revisá los datos." };
  }
  revalidatePath(RUTA);
  revalidatePath("/liquidacion/horas");
  return { guardado: operacion === "eliminar" ? "eliminacion" : operacion };
}

const esquemaConfirmacion = z.object({
  empleado: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int()),
  calendarioId: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int()),
  motivo: z.string(),
});

export async function guardarConfirmacionFeriado(
  _: EstadoFormularioConfirmacionFeriado,
  form: FormData,
): Promise<EstadoFormularioConfirmacionFeriado> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("feriados:administrar")) {
    return { error: MENSAJES_CONFIRMACION["AUT-SIN-PERMISO"]! };
  }

  const entrada = esquemaConfirmacion.safeParse({
    empleado: texto(form, "empleado"),
    calendarioId: texto(form, "calendarioId"),
    motivo: texto(form, "motivo"),
  });
  if (!entrada.success) return { error: "Completá empleado, feriado y motivo." };

  const sinTrabajo = texto(form, "sinTrabajo") === "1";
  const desdeTexts = form.getAll("tramoDesde").map(String);
  const hastaTexts = form.getAll("tramoHasta").map(String);
  let tramos: readonly TramoEfectivo[] = [];
  if (!sinTrabajo) {
    if (desdeTexts.length === 0 || desdeTexts.length !== hastaTexts.length) {
      return { error: MENSAJES_CONFIRMACION["FER-CONFIRMACION-TRAMO-INVALIDO"]! };
    }
    const armados: TramoEfectivo[] = [];
    for (let i = 0; i < desdeTexts.length; i += 1) {
      const desde = minutosDeHHMM(desdeTexts[i]!, false);
      const hasta = minutosDeHHMM(hastaTexts[i]!, true);
      if (!Number.isInteger(desde) || !Number.isInteger(hasta) || desde > 1439 || desde === hasta) {
        return { error: MENSAJES_CONFIRMACION["FER-CONFIRMACION-TRAMO-INVALIDO"]! };
      }
      armados.push({ desde, hasta });
    }
    tramos = armados;
  }

  try {
    await liquidacion.guardarConfirmacionFeriado(actor, {
      empleadoId: idDe<"Empleado">(entrada.data.empleado),
      calendarioId: entrada.data.calendarioId,
      tramos,
      motivo: entrada.data.motivo,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { error: MENSAJES_CONFIRMACION[error.codigo] ?? "No se pudo guardar la confirmación. Revisá los datos." };
  }
  revalidatePath(RUTA);
  revalidatePath("/liquidacion/horas");
  return { guardado: true };
}

export async function consultarConfirmacionFeriado(empleadoId: number, calendarioId: number) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("feriados:administrar")) return null;
  if (!Number.isSafeInteger(empleadoId) || empleadoId < 1 || !Number.isSafeInteger(calendarioId) || calendarioId < 1) {
    return null;
  }
  return liquidacion.consultarConfirmacionFeriado(actor, idDe<"Empleado">(empleadoId), calendarioId);
}

const MENSAJES_MASIVA: Record<string, string> = {
  "FER-CONFIRMACION-MOTIVO-REQUERIDO": "El motivo de la confirmación masiva es obligatorio.",
  "FER-CALENDARIO-NO-ENCONTRADO": "Ese día especial ya no está en el calendario.",
  "AUT-SIN-PERMISO": "No tenés permiso para confirmar jornadas en días especiales.",
  "AUT-FUERA-DE-ALCANCE": "Alguno de los legajos está fuera de tu alcance.",
  "EMP-NO-ENCONTRADO": "Alguno de los legajos no existe o no podés verlo.",
};

/** TK-103 · UC-76 masiva: confirma la jornada programada de una lista en una sola transacción. */
export async function confirmarMasivamenteJornada(
  _: EstadoConfirmacionMasiva,
  form: FormData,
): Promise<EstadoConfirmacionMasiva> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("feriados:administrar")) {
    return { error: MENSAJES_MASIVA["AUT-SIN-PERMISO"]! };
  }

  const calendarioId = Number(texto(form, "calendarioId"));
  const empleadoIds = form.getAll("empleadoIds").map(String)
    .filter((valor) => /^[1-9]\d*$/.test(valor)).map(Number);
  const motivo = texto(form, "motivo");
  if (!Number.isSafeInteger(calendarioId) || calendarioId < 1) {
    return { error: "Elegí el día especial." };
  }
  if (empleadoIds.length === 0) return { error: "Elegí al menos un empleado." };

  try {
    const resultado = await liquidacion.confirmarMasivamenteJornada(actor, {
      calendarioId,
      empleadoIds: empleadoIds.map((id) => idDe<"Empleado">(id)),
      motivo,
      reemplazar: texto(form, "reemplazar") === "1",
    });
    revalidatePath(RUTA);
    revalidatePath("/liquidacion/horas");
    return {
      resultado: {
        confirmadas: resultado.confirmadas.map(Number),
        sinJornada: resultado.sinJornada.map(Number),
        yaConfirmadas: resultado.yaConfirmadas.map(Number),
      },
    };
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { error: MENSAJES_MASIVA[error.codigo] ?? "No se pudo confirmar la jornada. Revisá los datos." };
  }
}

const MENSAJES_IMPORTACION: Record<string, string> = {
  "FER-IMPORTACION-NO-DISPONIBLE": "No se pudo consultar la fuente de feriados; podés cargarlos manualmente.",
  "FER-IMPORTACION-ANIO-INVALIDO": "Elegí un año válido.",
  "AUT-SIN-PERMISO": "No tenés permiso para importar feriados.",
  "FER-CALENDARIO-DUPLICADO": "Algunas fechas ya estaban cargadas y no se duplicaron.",
  "FER-CALENDARIO-NOMBRE-REQUERIDO": "La fuente devolvió un día sin nombre.",
  "FER-CALENDARIO-TIPO-INVALIDO": "La fuente devolvió un tipo de día no reconocido.",
  "FER-CALENDARIO-FECHA-INVALIDA": "La fuente devolvió una fecha no válida.",
};

/** TK-103 · UC-102: lee el año del formulario; `null` si no es un entero válido. */
function anioDeFormulario(form: FormData): number | null {
  const anio = Number(texto(form, "anio"));
  return Number.isSafeInteger(anio) && anio >= 2000 && anio <= 2100 ? anio : null;
}

/** TK-103 · UC-102: previsualiza los feriados del año sin guardar nada. */
export async function previsualizarImportacionFeriados(
  _: EstadoPrevisualizarImportacion,
  form: FormData,
): Promise<EstadoPrevisualizarImportacion> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("feriados:administrar")) {
    return { error: MENSAJES_IMPORTACION["AUT-SIN-PERMISO"]! };
  }
  const anio = anioDeFormulario(form);
  if (anio === null) return { error: MENSAJES_IMPORTACION["FER-IMPORTACION-ANIO-INVALIDO"]! };

  try {
    const previsualizacion = await liquidacion.previsualizarImportacionFeriados(actor, anio);
    return { previsualizacion };
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { error: MENSAJES_IMPORTACION[error.codigo] ?? "No se pudo consultar la fuente de feriados; podés cargarlos manualmente." };
  }
}

/** TK-103 · UC-102: importa solo las fechas seleccionadas que todavía no existen. */
export async function confirmarImportacionFeriados(
  _: EstadoConfirmarImportacion,
  form: FormData,
): Promise<EstadoConfirmarImportacion> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("feriados:administrar")) {
    return { error: MENSAJES_IMPORTACION["AUT-SIN-PERMISO"]! };
  }
  const anio = anioDeFormulario(form);
  if (anio === null) return { error: MENSAJES_IMPORTACION["FER-IMPORTACION-ANIO-INVALIDO"]! };
  const fechas = form.getAll("fechas").map(String).filter((valor) => /^\d{4}-\d{2}-\d{2}$/.test(valor));

  try {
    const resultado = await liquidacion.confirmarImportacionFeriados(actor, anio, fechas);
    revalidatePath(RUTA);
    revalidatePath("/liquidacion/horas");
    return { resultado };
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return { error: MENSAJES_IMPORTACION[error.codigo] ?? "No se pudieron importar los feriados. Reintentá." };
  }
}
