"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { crearContenedor } from "@/lib/container";
import type { EstadoEscala } from "@/components/vacaciones/FormularioEscala";
import type { EstadoSaldos } from "@/components/vacaciones/FormularioSaldos";

export async function guardarEscala(_: EstadoEscala, form: FormData): Promise<EstadoEscala> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:administrar")) return { error: "No tenés permiso para editar la escala." };
  const entrada = form.get("escala");
  const texto = typeof entrada === "string" ? entrada.trim() : "";
  const escala = [];
  for (const linea of texto.split(/\r?\n/)) {
    const tramo = /^(\d+)\s*,\s*(\d*)\s*,\s*(\d+)$/.exec(linea.trim());
    if (!tramo) return { texto, error: "Escribí cada tramo como desde, hasta, días. Dejá vacío el tope del último tramo." };
    escala.push({ aniosDesde: Number(tramo[1]), aniosHasta: tramo[2] ? Number(tramo[2]) : null, dias: Number(tramo[3]) });
  }
  const configuracion = await vacaciones.consultarEscala(actor);
  if (!configuracion) return { texto, error: "No hay una empresa única configurada." };
  try {
    await vacaciones.guardarEscalaAntiguedad(actor, configuracion.empresa, escala);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "VAC-ESCALA-SOLAPADA") return { texto, error: "Los tramos no pueden solaparse." };
    if (error.codigo === "VAC-ESCALA-INVALIDA") return { texto, error: "La escala debe empezar en cero, continuar sin huecos y terminar con un tramo sin tope. Los días deben ser positivos." };
    if (error.codigo === "AUT-SIN-PERMISO") return { texto, error: "No tenés permiso para editar la escala." };
    throw error;
  }
  revalidatePath("/vacaciones/configuracion");
  return { guardada: true };
}

export async function calcularSaldos(_: EstadoSaldos, form: FormData): Promise<EstadoSaldos> {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:administrar")) return { error: "No tenés permiso para calcular saldos." };
  const periodo = Number(form.get("periodo"));
  if (!Number.isInteger(periodo) || periodo < 1900 || periodo > 32767) {
    return { error: "Elegí un período válido." };
  }
  try {
    await vacaciones.calcularSaldos(actor, periodo);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "AUT-SIN-PERMISO") return { error: "No tenés permiso para calcular saldos." };
    if (error.codigo === "VAC-ESCALA-INCOMPLETA") {
      return { error: "La escala de antigüedad no cubre a todos los empleados. Revisá los tramos." };
    }
    if (error.codigo === "VAC-EMPRESA-INVALIDA") return { error: "No hay una empresa única configurada." };
    if (error.codigo === "VAC-PERIODO-INVALIDO") return { error: "Elegí un período válido." };
    throw error;
  }
  revalidatePath("/vacaciones/configuracion");
  return { calculado: true };
}
