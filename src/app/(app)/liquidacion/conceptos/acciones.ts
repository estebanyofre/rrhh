"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoTasa } from "@/components/liquidacion/FormularioTasa";
import type { EstadoConcepto, EstadoAsignacion } from "@/components/liquidacion/FormularioConcepto";
import type { EstadoPresentismo } from "@/components/liquidacion/FormularioPresentismo";
import type { EstadoPorcentajeDiaEspecial } from "@/components/liquidacion/PorcentajesDiasEspeciales";
import type { CasoPagoDiaEspecial } from "@/application/liquidacion/PagoDiasEspeciales";

/** Acepta el ISO del selector de fecha y, por compatibilidad, el texto DD/MM/AAAA; valida que la fecha exista. */
function fechaISOdeTexto(valor: string): string {
  const isoDirecto = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor.trim())?.[0];
  if (isoDirecto) {
    const fecha = new Date(`${isoDirecto}T00:00:00Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === isoDirecto ? isoDirecto : "";
  }
  const coincidencia = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim());
  if (!coincidencia) return "";
  const [, dia, mes, anio] = coincidencia;
  const iso = `${anio}-${mes}-${dia}`;
  const fecha = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== iso) return "";
  return iso;
}

/** UC-28: el porcentaje textual (10,5) a milésimas (10500); nulo si es inválido. */
function parsearTasa(texto: string): number | null {
  const partes = /^(\d{1,3})(?:\.(\d{1,3}))?$/.exec(texto);
  if (!partes) return null;
  return Number(partes[1]) * 1000 + Number((partes[2] ?? "").padEnd(3, "0"));
}

/** UC-28 · M4.1: el monto textual (5025,25) a centavos (502525); nulo si es inválido. */
function parsearMonto(texto: string): number | null {
  const partes = /^\d{1,13}(?:[.,]\d{1,2})?$/.exec(texto.replace(/\s/g, ""));
  if (!partes) return null;
  return Math.round(Number(partes[0].replace(",", ".")) * 100);
}

export async function cargarTasa(_: EstadoTasa, form: FormData): Promise<EstadoTasa> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) return { error: "No tenés permiso para cargar tasas." };

  const conceptoId = Number(form.get("conceptoId"));
  const tasaTexto = typeof form.get("tasa") === "string" ? (form.get("tasa") as string).replace(",", ".").trim() : "";
  const vigencia = typeof form.get("vigencia") === "string" ? (form.get("vigencia") as string) : "";
  const tasa = parsearTasa(tasaTexto);
  const desde = /^\d{4}-\d{2}$/.test(vigencia) ? `${vigencia}-01` : vigencia;

  if (!Number.isSafeInteger(conceptoId) || conceptoId < 1) return { error: "El concepto no es válido." };
  if (tasa === null || !Number.isSafeInteger(tasa) || tasa < 0 || tasa > 100000) {
    return { error: "La tasa tiene que estar entre 0 y 100, con hasta tres decimales." };
  }
  let retroactiva;
  try {
    retroactiva = await liquidacion.cargarTasaConcepto(actor, idDe<"Concepto">(conceptoId), tasa, desde);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para cargar tasas." };
    if (error.codigo === "LIQ-TASA-VALOR-INVALIDO") return { error: "La tasa tiene que estar entre 0 y 100, con hasta tres decimales." };
    if (error.codigo === "LIQ-TASA-VIGENCIA-INVALIDA") return { error: "Elegí el mes desde el que rige la tasa." };
    if (error.codigo === "TASA-VIGENCIA-SOLAPADA") return { error: "Esa vigencia se solapa con una tasa ya cargada para este concepto." };
    if (error.codigo === "LIQ-CONCEPTO-NO-ENCONTRADO") return { error: "No se encontró ese concepto." };
    throw error;
  }
  revalidatePath("/liquidacion/conceptos");
  return retroactiva ? { guardada: true, retroactiva } : { guardada: true };
}

const MENSAJES: Record<string, string> = {
  "LIQ-CONCEPTO-CODIGO-REQUERIDO": "Poné el código único del concepto.",
  "LIQ-CONCEPTO-NOMBRE-REQUERIDO": "Poné el nombre que ve la gente en el recibo.",
  "LIQ-CONCEPTO-ETAPA-REQUERIDA": "Elegí si actúa en el bruto o en el neto.",
  "LIQ-CONCEPTO-BASE-REQUERIDA": "Elegí la base sobre la que se calcula.",
  "LIQ-CONCEPTO-FORMA-REQUERIDA": "Elegí si es monto fijo o porcentaje.",
  "LIQ-CONCEPTO-MONTO-INVALIDO": "El monto fijo tiene que ser mayor a cero, con hasta dos decimales.",
  "LIQ-CONCEPTO-MONTO-INVALIDO-2": "El monto fijo tiene que ser mayor a cero, con hasta dos decimales.",
  "LIQ-CONCEPTO-ORDEN-INVALIDO": "El orden tiene que ser un número entero a partir de cero.",
  "LIQ-CONCEPTO-ALCANCE-INVALIDO": "Elegí un tipo y un alcance de la lista.",
  "LIQ-CONCEPTO-DUPLICADO": "Ya existe un concepto con ese código.",
  "LIQ-TASA-VALOR-INVALIDO": "El porcentaje tiene que estar entre 0 y 100, con hasta tres decimales.",
  "LIQ-TASA-VIGENCIA-INVALIDA": "Elegí el mes desde el que rige la vigencia.",
  "AUT-SIN-PERMISO": "No tenés permiso para administrar conceptos.",
};

/** El campo del formulario al que vuelve cada código de error (docs/02, UC-28). */
const CAMPO: Record<string, string> = {
  "LIQ-CONCEPTO-CODIGO-REQUERIDO": "codigo",
  "LIQ-CONCEPTO-DUPLICADO": "codigo",
  "LIQ-CONCEPTO-NOMBRE-REQUERIDO": "nombre",
  "LIQ-CONCEPTO-ETAPA-REQUERIDA": "etapa",
  "LIQ-CONCEPTO-BASE-REQUERIDA": "base",
  "LIQ-CONCEPTO-FORMA-REQUERIDA": "forma",
  "LIQ-CONCEPTO-MONTO-INVALIDO": "valor",
  "LIQ-CONCEPTO-ORDEN-INVALIDO": "orden",
  "LIQ-CONCEPTO-ALCANCE-INVALIDO": "tipo",
  "LIQ-TASA-VALOR-INVALIDO": "valor",
  "LIQ-TASA-VIGENCIA-INVALIDA": "vigencia",
};

/** UC-28 · M4.1 (RN-LIQ-33/34): alta del concepto con su primera vigencia. */
export async function guardarConcepto(_: EstadoConcepto, form: FormData): Promise<EstadoConcepto> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) return { error: "No tenés permiso para administrar conceptos." };

  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const codigo = texto("codigo").toUpperCase();
  const nombre = texto("nombre");
  const tipo = texto("tipo");
  const alcance = texto("alcance");
  const orden = Number(texto("orden"));
  const etapa = texto("etapa") || null;
  const base = texto("base") || null;
  const forma = texto("forma") || null;
  const valorTexto = texto("valor").replace(",", ".");
  const vigenciaTexto = texto("vigencia");
  const vigenteDesde = /^\d{4}-\d{2}$/.test(vigenciaTexto) ? `${vigenciaTexto}-01` : vigenciaTexto;

  const errores: { [campo: string]: string } = {};
  const formaElegida = forma === "FIJO" || forma === "PORCENTAJE" ? forma : null;
  const valorNumerico = formaElegida === "FIJO" ? parsearMonto(valorTexto) : parsearTasa(valorTexto);
  if (!codigo) errores.codigo = MENSAJES["LIQ-CONCEPTO-CODIGO-REQUERIDO"] ?? "";
  if (!nombre) errores.nombre = MENSAJES["LIQ-CONCEPTO-NOMBRE-REQUERIDO"] ?? "";
  if (!Number.isSafeInteger(orden) || orden < 0) errores.orden = MENSAJES["LIQ-CONCEPTO-ORDEN-INVALIDO"] ?? "";
  if (!tipo || !["APORTE", "CONTRIBUCION", "BONIFICACION", "DESCUENTO"].includes(tipo)) {
    errores.tipo = MENSAJES["LIQ-CONCEPTO-ALCANCE-INVALIDO"] ?? "";
  }
  if (!["EMPLEADO", "CATEGORIA"].includes(alcance)) {
    errores.alcance = MENSAJES["LIQ-CONCEPTO-ALCANCE-INVALIDO"] ?? "";
  }
  if (vigenteDesde === "" || !/^\d{4}-\d{2}-01$/.test(vigenteDesde)) {
    errores.vigencia = MENSAJES["LIQ-TASA-VIGENCIA-INVALIDA"] ?? "";
  }
  if (formaElegida === null && (tipo === "BONIFICACION" || tipo === "DESCUENTO")) {
    errores.forma = MENSAJES["LIQ-CONCEPTO-FORMA-REQUERIDA"] ?? "";
  }
  if (formaElegida === "FIJO" && (valorNumerico === null || valorNumerico <= 0)) {
    errores.valor = MENSAJES["LIQ-CONCEPTO-MONTO-INVALIDO"] ?? "";
  }
  if (formaElegida === "PORCENTAJE" && (valorNumerico === null || valorNumerico > 100000)) {
    errores.valor = MENSAJES["LIQ-TASA-VALOR-INVALIDO"] ?? "";
  }
  if (Object.keys(errores).length > 0) return { errores };

  try {
    const empresaId = await liquidacion.empresaUnica(actor);
    if (empresaId === null) return { error: "No hay una empresa única configurada." };
    await liquidacion.crearConcepto(actor, {
      empresaId: idDe<"Empresa">(empresaId),
      codigo, nombre,
      tipo: tipo as "APORTE" | "CONTRIBUCION" | "BONIFICACION" | "DESCUENTO",
      alcance: alcance as "EMPLEADO" | "CATEGORIA",
      orden,
      vigencia: {
        etapa: (etapa || null) as "BRUTO" | "NETO" | null,
        base: (base || null) as "BRUTO_SIN_FALTAS" | "BRUTO_CON_FALTAS" | "SALARIO_BASICO" | null,
        forma: formaElegida,
        tasa: formaElegida === "PORCENTAJE" ? valorNumerico : null,
        montoCentavos: formaElegida === "FIJO" ? valorNumerico : null,
        vigenteDesde,
      },
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const campo = CAMPO[error.codigo];
    const mensaje = MENSAJES[error.codigo];
    if (!campo || !mensaje) throw error;
    return { errores: { [campo]: mensaje } };
  }
  revalidatePath("/liquidacion/conceptos");
  return { guardado: true };
}

/** UC-28 · M4.1 (RN-LIQ-34): nueva vigencia de etapa para un concepto existente. */
export async function cargarVigenciaEtapa(_: EstadoConcepto, form: FormData): Promise<EstadoConcepto> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) return { error: "No tenés permiso para administrar conceptos." };

  const conceptoId = Number(form.get("conceptoId"));
  const etapa = texto(form, "etapa") || null;
  const base = texto(form, "base") || null;
  const forma = texto(form, "forma") || null;
  const valorTexto = texto(form, "valor").replace(",", ".");
  const vigenciaTexto = texto(form, "vigencia");
  const vigenteDesde = /^\d{4}-\d{2}$/.test(vigenciaTexto) ? `${vigenciaTexto}-01` : vigenciaTexto;
  const formaElegida = forma === "FIJO" || forma === "PORCENTAJE" ? forma : null;
  const valorNumerico = formaElegida === "FIJO" ? parsearMonto(valorTexto) : parsearTasa(valorTexto);
  const errores: { [campo: string]: string } = {};
  if (!Number.isSafeInteger(conceptoId) || conceptoId < 1) return { error: "El concepto no es válido." };
  if (!etapa) errores.etapa = MENSAJES["LIQ-CONCEPTO-ETAPA-REQUERIDA"] ?? "";
  if (!base) errores.base = MENSAJES["LIQ-CONCEPTO-BASE-REQUERIDA"] ?? "";
  if (!formaElegida) errores.forma = MENSAJES["LIQ-CONCEPTO-FORMA-REQUERIDA"] ?? "";
  if (formaElegida === "FIJO" && (valorNumerico === null || valorNumerico <= 0)) {
    errores.valor = MENSAJES["LIQ-CONCEPTO-MONTO-INVALIDO"] ?? "";
  }
  if (formaElegida === "PORCENTAJE" && (valorNumerico === null || valorNumerico > 100000)) {
    errores.valor = MENSAJES["LIQ-TASA-VALOR-INVALIDO"] ?? "";
  }
  if (!/^\d{4}-\d{2}-01$/.test(vigenteDesde)) errores.vigencia = MENSAJES["LIQ-TASA-VIGENCIA-INVALIDA"] ?? "";
  if (Object.keys(errores).length > 0) return { errores };

  try {
    const retroactiva = await liquidacion.cargarVigenciaConcepto(actor, idDe<"Concepto">(conceptoId), {
      etapa: etapa as "BRUTO" | "NETO", base: base as "BRUTO_SIN_FALTAS" | "BRUTO_CON_FALTAS" | "SALARIO_BASICO",
      forma: formaElegida,
      tasa: formaElegida === "PORCENTAJE" ? valorNumerico : null,
      montoCentavos: formaElegida === "FIJO" ? valorNumerico : null,
      vigenteDesde,
    });
    revalidatePath("/liquidacion/conceptos");
    return retroactiva ? { guardado: true, retroactiva } : { guardado: true };
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const campo = CAMPO[error.codigo];
    const mensaje = MENSAJES[error.codigo];
    if (!campo || !mensaje) throw error;
    return { errores: { [campo]: mensaje } };
  }
}

/** UC-28 · M4.1 (RN-LIQ-33): asigna el concepto por empleado o por categoría. */
export async function asignarConcepto(_: EstadoAsignacion, form: FormData): Promise<EstadoAsignacion> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) return { error: "No tenés permiso para administrar conceptos." };

  const conceptoId = Number(form.get("conceptoId"));
  const alcance = texto(form, "alcance");
  const empleadoId = Number(form.get("empleadoId"));
  const categoriaId = Number(form.get("categoriaId"));
  const vigenciaDesde = texto(form, "vigenciaDesde");
  const vigenciaHasta = texto(form, "vigenciaHasta");

  if (!Number.isSafeInteger(conceptoId) || conceptoId < 1) return { error: "El concepto no es válido." };
  if (!["EMPLEADO", "CATEGORIA"].includes(alcance)) {
    return { error: "La asignación es por empleado o por categoría." };
  }
  if (alcance === "EMPLEADO" && (!Number.isSafeInteger(empleadoId) || empleadoId < 1)) {
    return { error: "Elegí el empleado que recibe el concepto." };
  }
  if (alcance === "CATEGORIA" && (!Number.isSafeInteger(categoriaId) || categoriaId < 1)) {
    return { error: "Elegí la categoría que recibe el concepto." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vigenciaDesde)) return { error: "Elegí desde qué día rige la asignación." };
  if (vigenciaHasta !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(vigenciaHasta)) {
    return { error: "La fecha de fin de la asignación no es válida." };
  }
  try {
    await liquidacion.asignarConcepto(actor, {
      conceptoId: idDe<"Concepto">(conceptoId),
      empleadoId: alcance === "EMPLEADO" ? empleadoId : null,
      categoriaId: alcance === "CATEGORIA" ? categoriaId : null,
      vigenteDesde: vigenciaDesde, vigenteHasta: vigenciaHasta === "" ? null : vigenciaHasta,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "LIQ-ASIGNACION-SOLAPADA") {
      return { error: "Ya hay una asignación que se solapa para ese alcance." };
    }
    if (error.codigo === "LIQ-ASIGNACION-INVALIDA") {
      return { error: "La asignación es por empleado o por categoría." };
    }
    if (error.codigo === "LIQ-CONCEPTO-NO-ENCONTRADO") return { error: "No se encontró ese concepto." };
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para administrar conceptos." };
    throw error;
  }
  revalidatePath("/liquidacion/conceptos");
  return { asignado: true };
}

/** Lectura textual segura dentro de una acción. */
function texto(form: FormData, campo: string): string {
  const valor = form.get(campo);
  return typeof valor === "string" ? valor.trim() : "";
}

/** UC-45 · RN-LIQ-38: configura el presentismo por categoría y vigencia. */
export async function guardarPresentismo(_: EstadoPresentismo, form: FormData): Promise<EstadoPresentismo> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) return { error: "No tenés permiso para configurar el presentismo." };

  const categoriaId = Number(form.get("categoriaId"));
  const formaTexto = texto(form, "forma");
  const forma = formaTexto === "FIJO" || formaTexto === "PORCENTAJE" ? formaTexto : null;
  const baseTexto = texto(form, "base");
  const base = baseTexto === "SALARIO_BASICO" || baseTexto === "BRUTO_SIN_FALTAS" ? baseTexto : null;
  // TK-67: sin estos campos (formularios anteriores) rige el criterio anterior.
  const efectoTexto = texto(form, "efecto");
  const efecto = efectoTexto === "" ? undefined
    : efectoTexto === "PERDIDA_TOTAL" || efectoTexto === "PRORRATEO" ? efectoTexto : null;
  const prorrateoTexto = texto(form, "prorrateoPor");
  const prorrateoPor = prorrateoTexto === "" ? undefined
    : prorrateoTexto === "DIAS" || prorrateoTexto === "HORAS" ? prorrateoTexto : null;
  const criterioTexto = texto(form, "criterio");
  const criterio = criterioTexto === "" ? undefined
    : criterioTexto === "ANTERIOR" || criterioTexto === "CONFIRMADO" ? criterioTexto : null;
  const valorTexto = texto(form, "valor").replace(",", ".");
  const vigenciaTexto = texto(form, "vigencia");
  const vigenteDesde = /^\d{4}-\d{2}$/.test(vigenciaTexto) ? `${vigenciaTexto}-01` : vigenciaTexto;

  const errores: { [campo: string]: string } = {};
  if (!Number.isSafeInteger(categoriaId) || categoriaId < 1) errores.categoria = "Elegí la categoría.";
  if (!forma) errores.forma = "Elegí si es monto fijo o porcentaje.";
  if (!base) errores.base = "Elegí la base: salario básico o bruto sin faltas.";
  if (efecto === null) errores.efecto = "Elegí pérdida total o prorrateo.";
  if (prorrateoPor === null) errores.prorrateoPor = "Elegí prorrateo por días u horas.";
  if (criterio === null) errores.criterio = "Elegí el criterio de faltas.";
  const valorNumerico = forma === "FIJO" ? parsearMonto(valorTexto) : parsearTasa(valorTexto);
  if (forma === "FIJO" && (valorNumerico === null || valorNumerico <= 0)) {
    errores.valor = "El monto fijo tiene que ser mayor a cero, con hasta dos decimales.";
  }
  if (forma === "PORCENTAJE" && (valorNumerico === null || valorNumerico > 100000)) {
    errores.valor = "El porcentaje tiene que estar entre 0 y 100, con hasta tres decimales.";
  }
  if (!/^\d{4}-\d{2}-01$/.test(vigenteDesde)) errores.vigencia = "Elegí el mes desde el que rige.";
  if (Object.keys(errores).length > 0) return { errores };

  try {
    await liquidacion.configurarPresentismo(actor, {
      categoriaId,
      forma: forma!, base: base!,
      tasa: forma === "PORCENTAJE" ? valorNumerico : null,
      montoCentavos: forma === "FIJO" ? valorNumerico : null,
      vigenteDesde, efecto: efecto || undefined, prorrateoPor: prorrateoPor || undefined,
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
  revalidatePath("/liquidacion/conceptos");
  return { guardado: true };
}

const CASOS_PORCENTAJE: readonly CasoPagoDiaEspecial[] = [
  "FERIADO_TRABAJADO",
  "FERIADO_NO_TRABAJADO",
  "NO_LABORABLE_TRABAJADO",
  "NO_LABORABLE_NO_TRABAJADO",
];

/**
 * TK-103 · UC-101 (RN-LIQ-51): guarda una nueva vigencia del porcentaje de
 * pago de un día especial. El porcentaje se ingresa en % (100 % = 100000
 * milésimas, 0–200 % con hasta tres decimales) y la empresa sale del actor.
 */
export async function guardarPorcentajeDiaEspecial(
  _: EstadoPorcentajeDiaEspecial,
  form: FormData,
): Promise<EstadoPorcentajeDiaEspecial> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) {
    return { error: "No tenés permiso para configurar porcentajes de pago." };
  }
  if (actor.empresaId === null) return { error: "No hay una empresa activa." };

  const casoTexto = texto(form, "caso");
  const caso = (CASOS_PORCENTAJE as readonly string[]).includes(casoTexto)
    ? (casoTexto as CasoPagoDiaEspecial) : null;
  const milesimas = parsearTasa(texto(form, "porcentaje").replace(",", "."));
  const vigenteDesde = fechaISOdeTexto(texto(form, "vigencia"));
  const motivo = texto(form, "motivo");

  const errores: { [campo: string]: string } = {};
  if (!caso) errores.caso = "Elegí el caso.";
  if (milesimas === null || milesimas > 200000) {
    errores.porcentaje = "El porcentaje tiene que estar entre 0 y 200, con hasta tres decimales.";
  }
  if (!vigenteDesde) errores.vigencia = "Ingresá una fecha válida (DD/MM/AAAA).";
  if (!motivo) errores.motivo = "El motivo es obligatorio.";
  if (Object.keys(errores).length > 0) return { errores };

  try {
    await liquidacion.guardarPorcentajeDiaEspecial(actor, {
      empresaId: idDe<"Empresa">(actor.empresaId),
      caso: caso!,
      milesimas: milesimas!,
      vigenteDesde,
      motivo,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") {
      return { error: "No tenés permiso para configurar porcentajes de pago." };
    }
    if (error.codigo === "FER-PAGO-CASO-INVALIDO") return { errores: { caso: "Elegí el caso." } };
    if (error.codigo === "FER-PAGO-PORCENTAJE-INVALIDO") {
      return { errores: { porcentaje: "El porcentaje tiene que estar entre 0 y 200, con hasta tres decimales." } };
    }
    if (error.codigo === "FER-PAGO-VIGENCIA-INVALIDA") {
      return { errores: { vigencia: "Ingresá una fecha válida (DD/MM/AAAA)." } };
    }
    if (error.codigo === "FER-PAGO-VIGENCIA-SOLAPADA") {
      return { errores: { vigencia: "Esa vigencia se solapa con un porcentaje ya cargado para este caso." } };
    }
    throw error;
  }
  revalidatePath("/liquidacion/conceptos");
  return { guardado: true };
}
