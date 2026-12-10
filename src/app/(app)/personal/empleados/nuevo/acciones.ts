"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { DomainError } from "@/domain/shared/DomainError";
import { empresaId, idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { EstadoAltaEmpleado } from "@/components/personal/FormularioEmpleado";
import { CAMPOS_OPCIONALES_EMPLEADO } from "@/application/personal/DatosOpcionalesEmpleado";

const id = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int());
const esquema = z.object({
  dni: z.string().regex(/^\d{8}$/),
  nombres: z.string().min(1),
  apellido: z.string().min(1),
  fechaIngreso: z.iso.date(),
  unidad: id,
  categoria: id,
  formaPago: id,
});

export async function guardarEmpleado(_: EstadoAltaEmpleado, form: FormData): Promise<EstadoAltaEmpleado> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return { error: "No tenés permiso para crear legajos." };
  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const opcionales = Object.fromEntries(
    CAMPOS_OPCIONALES_EMPLEADO.map((campo) => [campo, texto(campo)] as const).filter(([, valor]) => valor !== ""),
  );
  const datos = {
    dni: texto("dni"), nombres: texto("nombres"), apellido: texto("apellido"), fechaIngreso: texto("fechaIngreso"),
    unidad: texto("unidad"), categoria: texto("categoria"), formaPago: texto("formaPago"),
    ...opcionales,
  };
  if (opcionales.fechaNacimiento && !z.iso.date().safeParse(opcionales.fechaNacimiento).success) {
    return { datos, error: "Ingresá una fecha de nacimiento válida." };
  }
  if (opcionales.email && !z.email().safeParse(opcionales.email).success) {
    return { datos, error: "Ingresá un correo electrónico válido." };
  }
  const entrada = esquema.safeParse(datos);
  if (!entrada.success) return { datos, error: "Completá los datos obligatorios. El DNI debe tener ocho dígitos." };
  const mesActual = new Intl.DateTimeFormat("sv-SE", {
    timeZone: process.env.APP_TIMEZONE ?? "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit",
  }).format(new Date());
  if (datos.fechaIngreso.slice(0, 7) > mesActual) {
    return { datos, error: "La fecha de ingreso no puede ser posterior al mes en curso." };
  }
  const opciones = await personal.opcionesAltaEmpleado(actor);
  if (!opciones) return { datos, error: "No hay una empresa disponible para el alta." };
  const { dni, nombres, apellido, fechaIngreso, unidad, categoria, formaPago } = entrada.data;
  let legajoId: number;
  try {
    legajoId = await personal.crearEmpleado(actor, {
      ...opcionales,
      empresaId: empresaId(Number(opciones.empresaId)), dni, nombres, apellido, fechaIngreso,
      unidadId: idDe<"UnidadNegocio">(unidad), categoriaId: idDe<"Categoria">(categoria),
      formaPagoId: idDe<"FormaPago">(formaPago),
    });
  } catch (error) {
    if (error instanceof DomainError && error.codigo === "EMP-DOCUMENTO-INVALIDO") {
      const campo = error.parametros.campo;
      const longitud = campo === "cbu" ? 22 : campo === "dni" ? 8 : 11;
      const nombreCampo = campo === "cuitCuil" ? "CUIT/CUIL" : String(campo).toUpperCase();
      return { datos, error: `${nombreCampo} debe tener ${longitud} dígitos.` };
    }
    if (error instanceof DomainError && error.codigo === "EMP-CUIT-CUIL-DUPLICADO") {
      return { datos, error: "Ya existe un legajo con ese CUIT/CUIL." };
    }
    if (error instanceof DomainError && error.codigo === "EMP-DNI-DUPLICADO") {
      return { datos, error: "Ya existe un legajo con ese DNI." };
    }
    if (error instanceof DomainError && ["AUT-SIN-PERMISO", "AUT-FUERA-DE-ALCANCE"].includes(error.codigo)) {
      return { datos, error: "No tenés permiso para crear un legajo en esa unidad." };
    }
    if (error instanceof Error && typeof error.cause === "object" && error.cause &&
        "code" in error.cause && error.cause.code === "23503") {
      return { datos, error: "La unidad, categoría o forma de pago ya no está disponible. Revisá la selección." };
    }
    throw error;
  }
  // UC-41 · M2.1: desde el alta se puede continuar directo a configurar el
  // horario del legajo recién creado; sin la marca se conserva el flujo previo.
  if (form.get("continuarHorario") === "1") {
    redirect(`/personal/empleados/${legajoId}/horario`);
  }
  return { creado: true, creadoId: legajoId };
}
