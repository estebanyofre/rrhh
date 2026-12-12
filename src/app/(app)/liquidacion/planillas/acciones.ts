"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { CambioLineaPlanilla } from "@/application/liquidacion/EditarLineaPlanilla";
import type { EstadoDecisionPresentismo } from "@/components/liquidacion/FormularioDecisionPresentismo";

export async function generarBorrador(_: string, form: FormData): Promise<string> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("planilla:generar")) return "No tenés permiso para generar planillas.";

  const existente = form.get("periodoId");
  const mes = form.get("mes");
  const partes = typeof mes === "string" ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes) : null;
  const id = typeof existente === "string" && /^\d+$/.test(existente) ? Number(existente) : 0;
  if (existente !== null ? !Number.isSafeInteger(id) || id < 1 : !partes || Number(partes[1]) < 1900) {
    return "Elegí un período válido.";
  }

  let periodo;
  try {
    periodo = partes && existente === null
      ? await liquidacion.prepararPeriodo(actor, Number(partes[1]), Number(partes[2]))
      : idDe<"PeriodoLiquidacion">(id);
    await liquidacion.generarPlanilla(actor, periodo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "LIQ-PERIODO-DUPLICADO") return "Solo se puede recalcular un borrador.";
    if (error.codigo === "LIQ-PERIODO-INVALIDO") return "No se encontró el período.";
    if (error.codigo === "EMP-SIN-UNIDAD") return "Hay un empleado sin unidad de negocio al primer día trabajado.";
    if (error.codigo === "AUT-SIN-PERMISO") return "No tenés permiso para generar planillas.";
    throw error;
  }

  revalidatePath("/liquidacion/planillas");
  redirect(`/liquidacion/planillas/${periodo}`);
}

export async function editarLineaBorrador(_: { mensaje?: string; error?: string }, form: FormData) {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("planilla:generar")) return { error: "No tenés permiso para editar planillas." };
  const periodo = Number(form.get("periodoId"));
  const empleado = Number(form.get("empleadoId"));
  if (![periodo, empleado].every((id) => Number.isSafeInteger(id) && id > 0)) {
    return { error: "No se encontró la línea." };
  }
  const empleadoId = idDe<"Empleado">(empleado);
  const tipo = form.get("tipo");
  let cambio: CambioLineaPlanilla;
  if (tipo === "AJUSTE") {
    const importe = /^(-?)(\d{1,10})(?:[,.](\d{1,2}))?$/.exec(String(form.get("importe") ?? "").trim());
    if (!importe) return { error: "Ingresá un importe con hasta dos decimales." };
    const centavos = (Number(importe[2]) * 100 + Number((importe[3] ?? "").padEnd(2, "0"))) * (importe[1] ? -1 : 1);
    cambio = { empleadoId, tipo, descripcion: String(form.get("descripcion") ?? ""), centavos };
  } else if (tipo === "FORMA_PAGO") {
    const formaPagoId = Number(form.get("formaPagoId"));
    if (!Number.isSafeInteger(formaPagoId) || formaPagoId < 1) return { error: "Elegí una forma de pago." };
    cambio = { empleadoId, tipo, formaPagoId };
  } else {
    return { error: "La acción no es válida." };
  }
  try {
    await liquidacion.editarLineaPlanilla(actor, idDe<"PeriodoLiquidacion">(periodo), cambio);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensajes: Record<string, string> = {
      "LIQ-AJUSTE-INVALIDO": "Ingresá una descripción y un importe distinto de cero.",
      "LIQ-FORMA-PAGO-INVALIDA": "La forma de pago elegida no está disponible.",
      "LIQ-PERIODO-DUPLICADO": "Solo se puede editar un borrador.",
      "LIQ-LINEA-NO-ENCONTRADA": "La línea ya no existe en el borrador.",
      "AUT-SIN-PERMISO": "No tenés permiso para editar planillas.",
      "EMP-SIN-UNIDAD": "El empleado no tiene unidad al primer día trabajado.",
    };
    if (mensajes[error.codigo]) return { error: mensajes[error.codigo] };
    throw error;
  }
  revalidatePath(`/liquidacion/planillas/${periodo}`);
  return { mensaje: "Línea recalculada." };
}

export async function transicionarBorrador(_: string, form: FormData): Promise<string> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  const accion = form.get("accion");
  if (accion !== "ENVIAR" && accion !== "DEVOLVER") return "La acción no es válida.";
  if (!actor?.permisos.has(accion === "ENVIAR" ? "planilla:enviar" : "planilla:devolver")) {
    return "No tenés permiso para cambiar el estado de la planilla.";
  }
  const id = Number(form.get("periodoId"));
  if (!Number.isSafeInteger(id) || id < 1) return "No se encontró el período.";
  const motivo = String(form.get("motivo") ?? "");
  try {
    await liquidacion.transicionarPlanilla(actor, idDe<"PeriodoLiquidacion">(id), accion, motivo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "LIQ-LINEAS-BLOQUEADAS") return "Resolvé las líneas bloqueadas antes de enviar.";
    if (error.codigo === "LIQ-PRESENTISMO-PENDIENTE") return "Hay propuestas de presentismo pendientes de decisión.";
    if (error.codigo === "LIQ-MOTIVO-REQUERIDO") return "Ingresá el motivo de devolución.";
    if (error.codigo === "LIQ-TRANSICION-INVALIDA") return "La planilla ya cambió de estado. Volvé a abrirla.";
    if (error.codigo === "LIQ-PERIODO-INVALIDO") return "No se encontró el período.";
    if (error.codigo === "AUT-SIN-PERMISO") return "No tenés permiso para cambiar el estado de la planilla.";
    throw error;
  }
  revalidatePath("/liquidacion/planillas");
  redirect(`/liquidacion/planillas/${id}`);
}

/** UC-46 · RN-LIQ-39 y TK-67: aplicar la reducción, pagar el íntegro, descartar o revertir. */
export async function decidirPresentismoPlanilla(
  _: EstadoDecisionPresentismo, form: FormData,
): Promise<EstadoDecisionPresentismo> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("planilla:generar")) return { error: "No tenés permiso para decidir el presentismo." };
  const planillaId = Number(form.get("planillaId"));
  const empleadoId = Number(form.get("empleadoId"));
  const accion = form.get("accion");
  const motivoTexto = form.get("motivo");
  const motivo = typeof motivoTexto === "string" && motivoTexto.trim() ? motivoTexto.trim() : null;
  if (!Number.isSafeInteger(planillaId) || planillaId < 1 ||
      !Number.isSafeInteger(empleadoId) || empleadoId < 1 ||
      (accion !== "APLICAR" && accion !== "PAGAR_INTEGRO" && accion !== "DESCARTAR" && accion !== "REVERTIR")) {
    return { error: "La decisión no es válida." };
  }
  try {
    await liquidacion.decidirPresentismo(actor, {
      planillaId: idDe<"Planilla">(planillaId), empleadoId, accion, motivo,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensajes: Record<string, string> = {
      "LIQ-PRESENTISMO-ESTADO-INVALIDO": "La propuesta ya no está en el estado necesario para esa acción.",
      "LIQ-PRESENTISMO-NO-ENCONTRADO": "No se encontró la propuesta de presentismo.",
      "LIQ-TRANSICION-INVALIDA": "Solo se decide el presentismo en una planilla en borrador.",
      "AUT-SIN-PERMISO": "No tenés permiso para decidir el presentismo.",
    };
    if (mensajes[error.codigo]) return { error: mensajes[error.codigo] };
    throw error;
  }
  revalidatePath(`/liquidacion/planillas/${form.get("periodoId") ?? ""}`);
  return { decidida: true };
}

export async function confirmarPago(_: string, form: FormData): Promise<string> {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("planilla:pagar")) return "No tenés permiso para confirmar el pago.";
  const id = Number(form.get("periodoId"));
  if (!Number.isSafeInteger(id) || id < 1) return "No se encontró el período.";
  const textoFecha = String(form.get("fechaPago") ?? "").trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(textoFecha)
    ? textoFecha
    : /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(textoFecha)
      ? (() => { const f = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(textoFecha)!; return `${f[3]}-${f[2]}-${f[1]}`; })()
      : "";
  if (!iso) return "Ingresá una fecha de pago válida.";
  try {
    await liquidacion.confirmarPagoPlanilla(actor, idDe<"PeriodoLiquidacion">(id), iso);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "LIQ-FECHA-PAGO-INVALIDA") return "Ingresá una fecha de pago válida.";
    if (error.codigo === "LIQ-TRANSICION-INVALIDA") return "Solo se puede confirmar el pago de una planilla enviada.";
    if (error.codigo === "LIQ-PERIODO-INVALIDO") return "No se encontró el período.";
    if (error.codigo === "AUT-SIN-PERMISO") return "No tenés permiso para confirmar el pago.";
    throw error;
  }
  revalidatePath("/liquidacion/planillas");
  redirect(`/liquidacion/planillas/${id}`);
}
