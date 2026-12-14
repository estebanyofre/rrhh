"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, type TipoLicenciaId } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import type { CategoriaLicencia, UnidadLicencia } from "@/application/licencias/GestionarTiposLicencia";
import type { EstadoTipoLicencia } from "@/components/licencias/FormularioTipoLicencia";

const RUTA = "/licencias/configuracion";

function mensajeError(codigo: string): string | null {
  switch (codigo) {
    case "AUT-SIN-PERMISO": return "No tenés permiso para administrar los tipos de licencia.";
    case "LIC-TIPO-CODIGO-REQUERIDO": return "Ingresá el código del tipo.";
    case "LIC-TIPO-NOMBRE-REQUERIDO": return "Ingresá el nombre visible.";
    case "LIC-TIPO-DIAS-INVALIDOS": return "Los días de referencia tienen que ser un entero mayor que cero, o dejarse vacíos.";
    case "LIC-TIPO-NO-ENCONTRADO": return "No se encontró ese tipo.";
    case "LIC-TIPO-CON-SOLICITUDES": return "Ese tipo tiene solicitudes vivas y no se puede desactivar.";
    default: return null;
  }
}

export async function guardarTipoLicencia(_: EstadoTipoLicencia, form: FormData): Promise<EstadoTipoLicencia> {
  const { sesion, licencias } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("licencias:administrar")) {
    return { error: "No tenés permiso para administrar los tipos de licencia." };
  }
  const codigo = typeof form.get("codigo") === "string" ? (form.get("codigo") as string) : "";
  const nombre = typeof form.get("nombre") === "string" ? (form.get("nombre") as string) : "";
  const unidad = (form.get("unidad") === "HABILES" ? "HABILES" : "CORRIDOS") as UnidadLicencia;
  const categoriaRaw = form.get("categoria");
  const categoria: CategoriaLicencia =
    categoriaRaw === "ENFERMEDAD_INCULPABLE" || categoriaRaw === "MATERNIDAD" || categoriaRaw === "OTRA"
      ? categoriaRaw
      : "ESPECIAL";
  const diasRaw = form.get("dias");
  const dias = typeof diasRaw === "string" && diasRaw.trim() !== "" ? Number(diasRaw) : null;
  try {
    await licencias.guardarTipoLicencia(actor, {
      codigo, nombre, unidad, dias,
      remunerada: form.get("remunerada") === "1",
      exigeCertificado: form.get("exigeCertificado") === "1",
      categoria,
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mensaje = mensajeError(error.codigo);
    if (!mensaje) throw error;
    return { error: mensaje };
  }
  revalidatePath(RUTA);
  return { guardado: true };
}

export async function desactivarTipoLicencia(form: FormData): Promise<void> {
  const { sesion, licencias } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("licencias:administrar")) return;
  const tipoNum = Number(form.get("tipoId"));
  if (!Number.isSafeInteger(tipoNum) || tipoNum < 1) return;
  try {
    await licencias.desactivarTipoLicencia(actor, idDe<"TipoLicencia">(tipoNum) as TipoLicenciaId);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    if (!mensajeError(error.codigo)) throw error;
    return;
  }
  revalidatePath(RUTA);
}
