"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CAMPOS_OPCIONALES_EMPLEADO } from "@/application/personal/DatosOpcionalesEmpleado";
import type { EstadoAltaEmpleado } from "@/components/personal/FormularioEmpleado";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

export async function guardarEdicionEmpleado(id: number, _: EstadoAltaEmpleado, form: FormData): Promise<EstadoAltaEmpleado> {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return { error: "No tenés permiso para editar legajos." };
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "El legajo no es válido." };
  const texto = (campo: string) => {
    const valor = form.get(campo);
    return typeof valor === "string" ? valor.trim() : "";
  };
  const opcionales = CAMPOS_OPCIONALES_EMPLEADO.map((campo) => [campo, texto(campo)] as const);
  const datos = {
    nombres: texto("nombres"), apellido: texto("apellido"), dni: texto("dni"),
    fechaIngreso: "", unidad: "", categoria: "", formaPago: "",
    ...Object.fromEntries(opcionales),
  };
  if (!datos.nombres || !datos.apellido) return { datos, error: "Completá los nombres y el apellido." };
  const nacimiento = texto("fechaNacimiento");
  if (nacimiento && !z.iso.date().safeParse(nacimiento).success) return { datos, error: "Ingresá una fecha de nacimiento válida." };
  const email = texto("email");
  if (email && !z.email().safeParse(email).success) return { datos, error: "Ingresá un correo electrónico válido." };

  try {
    await personal.editarEmpleado(actor, idDe<"Empleado">(id), {
      nombres: datos.nombres, apellido: datos.apellido, dni: datos.dni,
      ...Object.fromEntries(opcionales.map(([campo, valor]) => [campo, valor || null])),
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (error.codigo === "EMP-DOCUMENTO-INVALIDO") {
      const campo = String(error.parametros.campo);
      const nombreCampo = campo === "cuitCuil" ? "CUIT/CUIL" : campo.toUpperCase();
      return { datos, error: `Revisá la cantidad de dígitos del ${nombreCampo}.` };
    }
    if (error.codigo === "EMP-DNI-DUPLICADO" || error.codigo === "EMP-CUIT-CUIL-DUPLICADO") {
      return { datos, error: "Ya existe otro legajo con el mismo documento." };
    }
    if (error.codigo === "AUT-SIN-PERMISO" || error.codigo === "EMP-NO-ENCONTRADO") {
      return { datos, error: "No tenés acceso para editar ese legajo." };
    }
    throw error;
  }
  revalidatePath("/personal/empleados");
  revalidatePath(`/personal/empleados/${id}`);
  redirect(`/personal/empleados/${id}?vista=datos`);
}
