"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import type { EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import type { EstadoEmpresa } from "@/components/organizacion/FormularioEmpresa";
import type { EstadoLogo } from "@/components/organizacion/PanelLogoEmpresa";
import { crearContenedor } from "@/lib/container";
import { textoDe } from "@/application/organizacion/EditarEmpresa";

/** Mensajes del dominio que la pantalla traduce; el resto sube como error interno. */
const MENSAJES: Record<string, string> = {
  "ORG-EMPRESA-NOMBRE-VACIO": "Ingresá el nombre de la empresa.",
  "ORG-EMPRESA-CUIT-INVALIDO": "El CUIT tiene que tener 11 dígitos, sin guiones.",
  "ORG-EMPRESA-YA-CONFIGURADA": "Ya hay una empresa configurada: editá sus datos en esta pantalla.",
  "ORG-EMPRESA-NO-CONFIGURADA": "Todavía no hay una empresa configurada: cargá sus datos en esta pantalla.",
  "ORG-EMPRESA-LOGO-INVALIDO": "Elegí una imagen PNG, JPG o WEBP de hasta 2 MB.",
};

function mensajeDe(error: unknown): string | undefined {
  if (error instanceof DomainError && MENSAJES[error.codigo]) return MENSAJES[error.codigo];
  return undefined;
}

/**
 * Guarda los datos de la empresa: si todavía no hay ninguna, la crea;
 * si ya existe, edita sus datos comerciales (UC-40).
 */
export async function guardarEmpresa(_: EstadoEmpresa, form: FormData): Promise<EstadoEmpresa> {
  const { sesion, organizacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("organizacion:administrar")) return { error: "No tenés permiso para configurar la empresa." };

  const datos = {
    nombre: textoDe(form.get("nombre")),
    razonSocial: textoDe(form.get("razonSocial")),
    cuit: textoDe(form.get("cuit")),
    nombreFantasia: textoDe(form.get("nombreFantasia")),
  };
  if (!datos.nombre) return { ...datos, errorNombre: "Ingresá el nombre de la empresa." };
  if (datos.cuit && !/^\d{11}$/.test(datos.cuit)) {
    return { ...datos, errorCuit: "El CUIT tiene que tener 11 dígitos, sin guiones." };
  }

  try {
    const actual = await organizacion.consultarEmpresa(actor);
    if (actual) {
      await organizacion.editarEmpresa(actor, datos);
    } else {
      await organizacion.registrarEmpresa(actor, datos);
    }
  } catch (error) {
    const mensaje = mensajeDe(error);
    if (mensaje) return { ...datos, error: mensaje };
    throw error;
  }
  revalidatePath("/administracion/empresa");
  return { ...datos, guardado: true };
}

/** Sube o reemplaza el logo de la empresa (UC-40). */
export async function guardarLogo(_: EstadoLogo, form: FormData): Promise<EstadoLogo> {
  const { sesion, organizacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("organizacion:administrar")) return { error: "No tenés permiso para configurar la empresa." };
  const archivo = form.get("logo");
  if (!(archivo instanceof File)) return { error: "Elegí una imagen para el logo." };

  try {
    await organizacion.cambiarLogoEmpresa(actor, archivo);
  } catch (error) {
    const mensaje = mensajeDe(error);
    if (mensaje) return { error: mensaje };
    throw error;
  }
  revalidatePath("/administracion/empresa");
  return { cambiado: true };
}

/** Quita el logo de la empresa y borra el archivo (UC-40). */
export async function quitarLogo(): Promise<EstadoConfirmacion> {
  const { sesion, organizacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("organizacion:administrar")) return { error: "No tenés permiso para configurar la empresa." };
  try {
    await organizacion.quitarLogoEmpresa(actor);
  } catch (error) {
    const mensaje = mensajeDe(error);
    if (mensaje) return { error: mensaje };
    throw error;
  }
  revalidatePath("/administracion/empresa");
  return {};
}
