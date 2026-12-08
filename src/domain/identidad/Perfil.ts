/** Perfiles del sistema. Su significado: docs/04-uml.md, sección 3.1. */
export const CODIGOS_DE_PERFIL = ["ADMIN", "RRHH", "FINANZAS", "JEFE_UNIDAD", "EMPLEADO"] as const;

export type CodigoPerfil = (typeof CODIGOS_DE_PERFIL)[number];

export function esCodigoDePerfil(valor: string): valor is CodigoPerfil {
  return (CODIGOS_DE_PERFIL as readonly string[]).includes(valor);
}
