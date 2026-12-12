import type { CodigoPerfil } from "./Perfil";

/**
 * Catálogo de permisos. El formato es `<modulo>:<accion>`.
 * Es código: la base lo carga desde acá a través de `supabase/seed.sql`, y un
 * test de integración verifica que las dos versiones coincidan.
 */
export const CODIGOS_DE_PERMISO = [
  "organizacion:administrar",
  "usuarios:administrar",
  "personal:leer",
  "personal:escribir",
  "categorias:administrar",
  "disciplina:administrar",
  "disciplina:leer",
  "faltas:registrar",
  "faltas:justificar",
  "faltas:revisar",
  "sanciones:registrar",
  "sanciones:anular",
  "vacaciones:administrar",
  "vacaciones:solicitar",
  "vacaciones:aprobar",
  "vacaciones:leer",
  "conceptos:administrar",
  "horas:cargar",
  "feriados:administrar",
  "planilla:generar",
  "planilla:enviar",
  "planilla:devolver",
  "planilla:pagar",
  "planilla:leer",
  "reportes:sueldos",
  "reportes:disciplina",
  "reportes:vacaciones",
  "equipos:administrar",
  "equipos:operar",
  "equipos:leer",
  "miperfil:editar",
] as const;

export type CodigoPermiso = (typeof CODIGOS_DE_PERMISO)[number];

export function esCodigoPermiso(valor: string): valor is CodigoPermiso {
  return (CODIGOS_DE_PERMISO as readonly string[]).includes(valor);
}

/**
 * Permisos iniciales de cada perfil. Es la matriz de docs/04-uml.md,
 * sección 3.2. Un permiso de JEFE_UNIDAD o EMPLEADO queda acotado por el
 * alcance del perfil.
 */
export const PERMISOS_POR_PERFIL: Record<CodigoPerfil, readonly CodigoPermiso[]> = {
  ADMIN: CODIGOS_DE_PERMISO,
  RRHH: [
    "usuarios:administrar",
    "personal:leer",
    "personal:escribir",
    "categorias:administrar",
    "disciplina:administrar",
    "disciplina:leer",
    "faltas:registrar",
    "faltas:justificar",
    "faltas:revisar",
    "sanciones:registrar",
    "sanciones:anular",
    "vacaciones:administrar",
    "vacaciones:solicitar",
    "vacaciones:aprobar",
    "vacaciones:leer",
    "conceptos:administrar",
    "horas:cargar",
    "feriados:administrar",
    "planilla:generar",
    "planilla:enviar",
    "planilla:devolver",
    "planilla:leer",
    "reportes:sueldos",
    "reportes:disciplina",
    "reportes:vacaciones",
    "equipos:administrar",
    "equipos:operar",
    "equipos:leer",
    "miperfil:editar",
  ],
  FINANZAS: [
    "personal:leer",
    "vacaciones:leer",
    "conceptos:administrar",
    "planilla:devolver",
    "planilla:pagar",
    "planilla:leer",
    "reportes:sueldos",
    "reportes:vacaciones",
    "miperfil:editar",
  ],
  JEFE_UNIDAD: [
    "personal:leer",
    "disciplina:leer",
    "faltas:registrar",
    "faltas:revisar",
    "sanciones:registrar",
    "vacaciones:aprobar",
    "vacaciones:leer",
    "horas:cargar",
    "reportes:disciplina",
    "reportes:vacaciones",
    "equipos:leer",
    "miperfil:editar",
  ],
  EMPLEADO: [
    "personal:leer",
    "disciplina:leer",
    "faltas:justificar",
    "vacaciones:solicitar",
    "vacaciones:leer",
    "planilla:leer",
    "equipos:leer",
    "miperfil:editar",
  ],
};
