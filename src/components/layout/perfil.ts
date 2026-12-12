import type { CodigoPerfil } from "@/application/shared/ContextoUsuario";

/** Nombres de perfil para la interfaz, según el glosario. */
export const ETIQUETA_PERFIL: Record<CodigoPerfil, string> = {
  ADMIN: "Administrador",
  RRHH: "Recursos Humanos",
  FINANZAS: "Finanzas",
  JEFE_UNIDAD: "Jefe de unidad",
  EMPLEADO: "Empleado",
};

/** Colores fijos por perfil (docs/05-diseno-de-interfaz.md, sección 4.1). */
export const ESTILO_PERFIL: Record<CodigoPerfil, string> = {
  ADMIN: "bg-purple text-white",
  RRHH: "bg-soft-blue text-text",
  FINANZAS: "bg-soft-green text-text",
  JEFE_UNIDAD: "bg-peach text-text",
  EMPLEADO: "bg-soft-pink text-text",
};

/** TK-39: sin perfil de empresa (super admin o sin empresa activa). */
export function etiquetaPerfil(perfil: CodigoPerfil | null): string {
  return perfil ? ETIQUETA_PERFIL[perfil] : "Super admin";
}

export function estiloPerfil(perfil: CodigoPerfil | null): string {
  return perfil ? ESTILO_PERFIL[perfil] : ESTILO_PERFIL.ADMIN;
}

/** Iniciales para el avatar, sin depender de una imagen externa. */
export function iniciales(nombre: string): string {
  const partes = nombre
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  return partes.map((parte) => parte[0]?.toUpperCase() ?? "").join("") || "?";
}
