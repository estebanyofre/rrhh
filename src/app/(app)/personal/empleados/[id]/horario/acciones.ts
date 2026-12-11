"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EstadoHorario, PrevisualizacionHorario } from "@/components/personal/FormularioHorario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { fechaISOdeTexto, minutosDeHHMM } from "./fechas";

/**
 * Acciones de servidor del editor de horario (UC-41). Son adaptadores finos:
 * convierten el formulario (fechas DD/MM/AAAA, horas HH:MM y la definición en
 * JSON) a los datos del dominio y traducen los errores `HOR-*` a mensajes.
 */

const esquemaDefinicion = z.object({
  semanasCiclo: z.number().int().min(1).max(26),
  reglasSemanales: z.array(z.object({
    diaSemana: z.number().int().min(1).max(7),
    semanaCiclo: z.number().int().min(1).max(26),
    tramos: z.array(z.object({ desde: z.number().int().min(0).max(1439), hasta: z.number().int().min(1).max(1440) })),
  })).max(7 * 26),
  reglasMensuales: z.array(z.object({
    diaSemana: z.number().int().min(1).max(7),
    ocurrencia: z.number().int().min(1).max(5),
    tramos: z.array(z.object({ desde: z.number().int().min(0).max(1439), hasta: z.number().int().min(1).max(1440) })),
  })).max(35),
  excepciones: z.array(z.object({
    fecha: z.iso.date(),
    sinJornada: z.boolean(),
    tramos: z.array(z.object({ desde: z.number().int().min(0).max(1439), hasta: z.number().int().min(1).max(1440) })),
  })).max(366),
  motivo: z.string().trim().optional(),
});

const MESSAGES: Record<string, string> = {
  "HOR-VIGENCIA-SOLAPADA": "La fecha nueva debe ser posterior al inicio del horario vigente.",
  "HOR-FECHA-INVALIDA": "Ingresá una fecha válida.",
  "HOR-VIGENCIA-INVALIDA": "La vigencia no puede terminar antes de empezar.",
  "HOR-CICLO-INVALIDO": "El ciclo debe tener entre 1 y 26 semanas.",
  "HOR-TRAMO-INVALIDO": "Revisá las horas de los tramos: desde y hasta no pueden coincidir.",
  "HOR-REGLA-INVALIDA": "Hay una regla fuera del ciclo o del día de la semana.",
  "HOR-REGLA-DUPLICADA": "Hay reglas repetidas para el mismo día y semana u ocurrencia.",
  "HOR-EXCEPCION-INVALIDA": "La excepción debe estar dentro de la vigencia y tener tramos si no es feriado.",
  "HOR-EXCEPCION-DUPLICADA": "Hay dos excepciones para la misma fecha.",
  "HOR-EXCEPCION-INEXISTENTE": "La excepción que se quita ya no existe.",
  "HOR-SIN-HORARIO": "El legajo todavía no tiene un horario vigente.",
  "AUT-SIN-PERMISO": "No podés configurar el horario de este legajo.",
  "AUT-FUERA-DE-ALCANCE": "El legajo está fuera de tu alcance.",
  "EMP-NO-ENCONTRADO": "El legajo no existe o no podés verlo.",
};

const mensaje = (error: unknown): string => {
  if (!(error instanceof DomainError)) throw error;
  return MESSAGES[error.codigo] ?? "No se pudo guardar el horario. Revisá los datos.";
};

export async function guardarHorario(id: number, _: EstadoHorario, form: FormData): Promise<EstadoHorario> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return { error: "No podés configurar el horario de este legajo." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "El legajo no es válido." };

  const texto = (campo: string) => (typeof form.get(campo) === "string" ? String(form.get(campo)) : "");
  const vigenteDesde = fechaISOdeTexto(texto("vigenteDesde"));
  let definicion: unknown;
  try {
    definicion = JSON.parse(texto("definicion"));
  } catch {
    return { error: "No se pudo leer la definición del horario." };
  }
  const entrada = esquemaDefinicion.safeParse(typeof definicion === "object" && definicion !== null ? definicion : {});
  if (!entrada.success || !vigenteDesde) return { error: "Ingresá una fecha de inicio válida y revisá la definición." };

  try {
    await personal.configurarHorario(actor, idDe<"Empleado">(id), { ...entrada.data, vigenteDesde });
  } catch (error) {
    return { datos: entrada.data, error: mensaje(error) };
  }
  revalidatePath(`/personal/empleados/${id}`);
  return { guardado: true, datos: entrada.data };
}

export async function agregarExcepcionHorario(id: number, _: EstadoHorario, form: FormData): Promise<EstadoHorario> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return { error: "No podés configurar el horario de este legajo." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "El legajo no es válido." };
  const fecha = fechaISOdeTexto(String(form.get("fecha") ?? ""));
  const sinJornada = form.get("sinJornada") === "on";
  if (!fecha) return { error: "Ingresá una fecha válida para el feriado o cambio puntual." };
  const texto = (campo: string) => String(form.get(campo) ?? "");
  const tramo = {
    desde: minutosDeHHMM(texto("desde")),
    hasta: minutosDeHHMM(texto("hasta")),
  };
  try {
    await personal.agregarExcepcionHorario(actor, idDe<"Empleado">(id), {
      fecha,
      sinJornada,
      tramos: sinJornada ? [] : [tramo],
    });
  } catch (error) {
    return { error: mensaje(error) };
  }
  revalidatePath(`/personal/empleados/${id}`);
  return { guardado: true };
}

export async function quitarExcepcionHorario(id: number, fechaTexto: string): Promise<void> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return;
  const fecha = fechaISOdeTexto(fechaTexto);
  if (!fecha) return;
  await personal.quitarExcepcionHorario(actor, idDe<"Empleado">(id), fecha);
  revalidatePath(`/personal/empleados/${id}`);
}

export async function previsualizarHorario(
  id: number,
  definicionTexto: string,
  vigenteDesdeTexto: string,
  desdeTexto: string,
  hastaTexto: string,
): Promise<PrevisualizacionHorario> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:leer")) return { error: "No podés ver el horario de este legajo." };
  const desde = fechaISOdeTexto(desdeTexto);
  const hasta = fechaISOdeTexto(hastaTexto);
  if (!desde || !hasta) return { error: "Ingresá un rango de vista previa válido." };
  let definicion: unknown;
  try {
    definicion = JSON.parse(definicionTexto);
  } catch {
    return { error: "No se pudo leer la definición del horario." };
  }
  const entrada = esquemaDefinicion.safeParse(typeof definicion === "object" && definicion !== null ? definicion : {});
  if (!entrada.success) return { error: "Revisá la definición del horario antes de previsualizar." };
  // La vista previa calcula con la vigencia tal como quedó en el formulario;
  // si su fecha aún no es válida se toma el inicio del rango pedido.
  const vigenteDesde = fechaISOdeTexto(vigenteDesdeTexto) || desde;
  try {
    const jornadas = await personal.previsualizarDefinicion(actor, idDe<"Empleado">(id),
      { ...entrada.data, vigenteDesde, vigenteHasta: null }, desde, hasta);
    if (!jornadas) return { error: "El legajo está fuera de tu alcance." };
    return { jornadas };
  } catch (error) {
    return { error: mensaje(error) };
  }
}
