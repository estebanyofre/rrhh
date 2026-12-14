/**
 * Permisos de negocio que una conexión MCP propia puede conceder. La
 * concesión efectiva siempre es la intersección con los permisos actuales
 * del titular en la empresa de la conexión (RN-MCP-02); esta lista solo
 * limita qué puede elegirse al emitir la credencial.
 */
export const PERMISOS_OPERATIVOS_MCP = [
  "personal:leer",
  "personal:escribir",
  "categorias:administrar",
  "horas:cargar",
  "feriados:administrar",
  "disciplina:leer",
  "faltas:registrar",
  "faltas:justificar",
  "faltas:revisar",
  "sanciones:registrar",
  "sanciones:anular",
  "vacaciones:leer",
  "vacaciones:solicitar",
  "vacaciones:aprobar",
] as const;

export type PermisoOperativoMcp = (typeof PERMISOS_OPERATIVOS_MCP)[number];
